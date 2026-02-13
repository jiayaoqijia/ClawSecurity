use serde::{Deserialize, Serialize};
use thiserror::Error;

#[cfg(target_os = "macos")]
use std::sync::OnceLock;

#[cfg(target_os = "macos")]
static INODE_PID_MAP: OnceLock<std::sync::Mutex<std::collections::HashMap<u64, u32>>> = OnceLock::new();

#[cfg(target_os = "macos")]
fn inode_pid_map() -> &'static std::sync::Mutex<std::collections::HashMap<u64, u32>> {
    INODE_PID_MAP.get_or_init(|| std::sync::Mutex::new(std::collections::HashMap::new()))
}

#[cfg(target_os = "macos")]
mod macos_ffi {
    use libc::c_int;

    pub const PROC_PIDTBSDINFO: c_int = 3;
    pub const PROC_PIDPATHINFO_MAXSIZE: u32 = 4096;
    // KERN_PROCARGS2 is not in the libc crate
    pub const KERN_PROCARGS2: c_int = 49;

    extern "C" {
        pub fn proc_listallpids(buffer: *mut libc::c_void, buffersize: c_int) -> c_int;
        pub fn proc_pidpath(pid: c_int, buffer: *mut libc::c_void, buffersize: u32) -> c_int;
        pub fn proc_pidinfo(
            pid: c_int,
            flavor: c_int,
            arg: u64,
            buffer: *mut libc::c_void,
            buffersize: c_int,
        ) -> c_int;
    }
}

/// Size of the macOS proc_bsdinfo struct (from <sys/proc_info.h>).
#[cfg(target_os = "macos")]
const PROC_BSDINFO_SIZE: i32 = 304;

#[derive(Error, Debug)]
pub enum ProcError {
    #[error("io error: {0}")]
    Io(#[from] std::io::Error),
    #[error("parse error: {0}")]
    Parse(String),
    #[error("process not found: {0}")]
    NotFound(u32),
    #[error("permission denied for pid {0}")]
    PermissionDenied(u32),
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProcInfo {
    pub pid: u32,
    pub ppid: u32,
    pub name: String,
    pub state: char,
    pub cmdline: String,
    pub exe_path: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TcpEntry {
    pub local_addr: String,
    pub local_port: u16,
    pub remote_addr: String,
    pub remote_port: u16,
    pub state: u8,
    pub inode: u64,
    pub uid: u32,
}

/// Convert an 8-char hex string (little-endian) to dotted-decimal IPv4.
/// E.g. "0100007F" -> "127.0.0.1"
pub fn hex_to_ipv4(hex: &str) -> String {
    let val = u32::from_str_radix(hex, 16).unwrap_or(0);
    // /proc/net/tcp stores IPs in host byte order (little-endian on x86)
    let b0 = (val & 0xFF) as u8;
    let b1 = ((val >> 8) & 0xFF) as u8;
    let b2 = ((val >> 16) & 0xFF) as u8;
    let b3 = ((val >> 24) & 0xFF) as u8;
    format!("{}.{}.{}.{}", b0, b1, b2, b3)
}

/// Convert a hex port string to u16.
/// E.g. "01BB" -> 443
pub fn hex_to_port(hex: &str) -> u16 {
    u16::from_str_radix(hex, 16).unwrap_or(0)
}

/// List all processes by reading /proc.
#[cfg(target_os = "linux")]
pub fn list_all_processes() -> Result<Vec<ProcInfo>, ProcError> {
    let mut procs = Vec::new();
    let proc_dir = std::fs::read_dir("/proc")?;

    for entry in proc_dir {
        let entry = match entry {
            Ok(e) => e,
            Err(_) => continue,
        };
        let name = entry.file_name();
        let name_str = name.to_string_lossy();

        // Only look at numeric directory names (PIDs)
        let pid: u32 = match name_str.parse() {
            Ok(p) => p,
            Err(_) => continue,
        };

        match read_proc_info(pid) {
            Ok(info) => procs.push(info),
            Err(ProcError::PermissionDenied(_)) => continue,
            Err(ProcError::Io(ref e)) if e.kind() == std::io::ErrorKind::PermissionDenied => {
                continue
            }
            Err(ProcError::NotFound(_)) => continue,
            Err(ProcError::Io(ref e)) if e.kind() == std::io::ErrorKind::NotFound => continue,
            Err(_) => continue,
        }
    }

    Ok(procs)
}

/// List all processes using macOS proc_listallpids + proc_pidinfo.
#[cfg(target_os = "macos")]
pub fn list_all_processes() -> Result<Vec<ProcInfo>, ProcError> {
    use macos_ffi::*;

    // First call: get PID count
    let count = unsafe { proc_listallpids(std::ptr::null_mut(), 0) };
    if count <= 0 {
        return Ok(vec![]);
    }

    // Allocate with headroom for new processes
    let buf_count = (count as usize) + 64;
    let mut pids = vec![0i32; buf_count];
    let buf_size = (buf_count * std::mem::size_of::<i32>()) as i32;

    let actual = unsafe { proc_listallpids(pids.as_mut_ptr() as *mut libc::c_void, buf_size) };
    if actual <= 0 {
        return Ok(vec![]);
    }

    let mut procs = Vec::new();
    for i in 0..actual as usize {
        let pid = pids[i];
        if pid <= 0 {
            continue;
        }
        match read_proc_info_macos(pid as u32) {
            Ok(info) => procs.push(info),
            Err(_) => continue, // Skip processes we can't read (EPERM, ESRCH)
        }
    }

    Ok(procs)
}

#[cfg(not(any(target_os = "linux", target_os = "macos")))]
pub fn list_all_processes() -> Result<Vec<ProcInfo>, ProcError> {
    Ok(vec![])
}

/// Read info for a single PID from /proc/{pid}/stat, cmdline, exe.
#[cfg(target_os = "linux")]
fn read_proc_info(pid: u32) -> Result<ProcInfo, ProcError> {
    let stat_path = format!("/proc/{}/stat", pid);
    let stat_content = std::fs::read_to_string(&stat_path).map_err(|e| {
        if e.kind() == std::io::ErrorKind::PermissionDenied {
            ProcError::PermissionDenied(pid)
        } else if e.kind() == std::io::ErrorKind::NotFound {
            ProcError::NotFound(pid)
        } else {
            ProcError::Io(e)
        }
    })?;

    // Parse /proc/{pid}/stat
    // Format: pid (name) state ppid ...
    // Name can contain spaces and parens, so find the last ')' to delimit it.
    let open = stat_content
        .find('(')
        .ok_or_else(|| ProcError::Parse("missing '(' in stat".to_string()))?;
    let close = stat_content
        .rfind(')')
        .ok_or_else(|| ProcError::Parse("missing ')' in stat".to_string()))?;

    let name = stat_content[open + 1..close].to_string();
    let rest = &stat_content[close + 2..]; // skip ") "
    let fields: Vec<&str> = rest.split_whitespace().collect();

    if fields.len() < 2 {
        return Err(ProcError::Parse("stat too short".to_string()));
    }

    let state = fields[0]
        .chars()
        .next()
        .ok_or_else(|| ProcError::Parse("empty state field".to_string()))?;
    let ppid: u32 = fields[1]
        .parse()
        .map_err(|_| ProcError::Parse(format!("invalid ppid: {}", fields[1])))?;

    // Read cmdline
    let cmdline = read_cmdline(pid).unwrap_or_default();

    // Read exe symlink
    let exe_path = std::fs::read_link(format!("/proc/{}/exe", pid))
        .ok()
        .map(|p| p.to_string_lossy().to_string());

    Ok(ProcInfo {
        pid,
        ppid,
        name,
        state,
        cmdline,
        exe_path,
    })
}

/// Read info for a single PID using macOS proc_pidinfo (raw byte buffer approach).
#[cfg(target_os = "macos")]
fn read_proc_info_macos(pid: u32) -> Result<ProcInfo, ProcError> {
    use macos_ffi::*;

    // Use a raw buffer for proc_pidinfo since the struct layout is complex
    let mut buffer = [0u8; PROC_BSDINFO_SIZE as usize];
    let ret = unsafe {
        proc_pidinfo(
            pid as i32,
            PROC_PIDTBSDINFO,
            0,
            buffer.as_mut_ptr() as *mut libc::c_void,
            PROC_BSDINFO_SIZE,
        )
    };
    if ret <= 0 {
        return Err(ProcError::NotFound(pid));
    }

    // Read fields at known offsets (from macOS proc_bsdinfo)
    let pbi_status = u32::from_ne_bytes(buffer[4..8].try_into().unwrap());
    let pbi_ppid = u32::from_ne_bytes(buffer[16..20].try_into().unwrap());

    // pbi_comm at offset 48, 16 bytes (MAXCOMLEN)
    let name = std::str::from_utf8(&buffer[48..64])
        .unwrap_or("")
        .trim_end_matches('\0')
        .to_string();

    // Map pbi_status to state char
    let state = match pbi_status {
        1 => 'I', // SIDL
        2 => 'R', // SRUN
        3 => 'S', // SSLEEP
        4 => 'T', // SSTOP
        5 => 'Z', // SZOMB
        _ => 'U', // Unknown
    };

    // Get exe path via proc_pidpath
    let mut path_buf = [0u8; PROC_PIDPATHINFO_MAXSIZE as usize];
    let path_ret = unsafe {
        proc_pidpath(
            pid as i32,
            path_buf.as_mut_ptr() as *mut libc::c_void,
            PROC_PIDPATHINFO_MAXSIZE,
        )
    };
    let exe_path = if path_ret > 0 {
        Some(
            std::str::from_utf8(&path_buf[..path_ret as usize])
                .unwrap_or("")
                .trim_end_matches('\0')
                .to_string(),
        )
    } else {
        None
    };

    let cmdline = read_cmdline_macos(pid).unwrap_or_default();

    Ok(ProcInfo {
        pid,
        ppid: pbi_ppid,
        name,
        state,
        cmdline,
        exe_path,
    })
}

/// Get child processes of a given parent PID.
#[cfg(target_os = "linux")]
pub fn get_children(ppid: u32) -> Result<Vec<ProcInfo>, ProcError> {
    let all = list_all_processes()?;
    Ok(all.into_iter().filter(|p| p.ppid == ppid).collect())
}

/// Get child processes of a given parent PID on macOS.
#[cfg(target_os = "macos")]
pub fn get_children(ppid: u32) -> Result<Vec<ProcInfo>, ProcError> {
    let all = list_all_processes()?;
    Ok(all.into_iter().filter(|p| p.ppid == ppid).collect())
}

#[cfg(not(any(target_os = "linux", target_os = "macos")))]
pub fn get_children(_ppid: u32) -> Result<Vec<ProcInfo>, ProcError> {
    Ok(vec![])
}

/// Read the command line of a process.
#[cfg(target_os = "linux")]
pub fn get_cmdline(pid: u32) -> Result<String, ProcError> {
    read_cmdline(pid)
}

/// Read the command line of a process on macOS via KERN_PROCARGS2.
#[cfg(target_os = "macos")]
pub fn get_cmdline(pid: u32) -> Result<String, ProcError> {
    read_cmdline_macos(pid)
}

#[cfg(not(any(target_os = "linux", target_os = "macos")))]
pub fn get_cmdline(_pid: u32) -> Result<String, ProcError> {
    Ok(String::new())
}

/// Internal helper to read /proc/{pid}/cmdline.
#[cfg(target_os = "linux")]
fn read_cmdline(pid: u32) -> Result<String, ProcError> {
    let path = format!("/proc/{}/cmdline", pid);
    let raw = std::fs::read(&path).map_err(|e| {
        if e.kind() == std::io::ErrorKind::PermissionDenied {
            ProcError::PermissionDenied(pid)
        } else if e.kind() == std::io::ErrorKind::NotFound {
            ProcError::NotFound(pid)
        } else {
            ProcError::Io(e)
        }
    })?;

    // NUL-separated arguments, join with spaces
    let cmdline: String = raw
        .split(|&b| b == 0)
        .filter(|s| !s.is_empty())
        .map(|s| String::from_utf8_lossy(s).to_string())
        .collect::<Vec<_>>()
        .join(" ");

    Ok(cmdline.trim().to_string())
}

/// Internal helper to read command line args on macOS via sysctl KERN_PROCARGS2.
#[cfg(target_os = "macos")]
fn read_cmdline_macos(pid: u32) -> Result<String, ProcError> {
    use macos_ffi::KERN_PROCARGS2;

    let mut mib = [libc::CTL_KERN, KERN_PROCARGS2, pid as i32];

    // First call: get buffer size
    let mut size: libc::size_t = 0;
    let ret = unsafe {
        libc::sysctl(
            mib.as_mut_ptr(),
            3,
            std::ptr::null_mut(),
            &mut size,
            std::ptr::null_mut(),
            0,
        )
    };
    if ret != 0 || size == 0 {
        let err = std::io::Error::last_os_error();
        if err.raw_os_error() == Some(libc::EPERM) {
            return Err(ProcError::PermissionDenied(pid));
        }
        return Err(ProcError::NotFound(pid));
    }

    // Second call: get data
    let mut buf = vec![0u8; size];
    let ret = unsafe {
        libc::sysctl(
            mib.as_mut_ptr(),
            3,
            buf.as_mut_ptr() as *mut libc::c_void,
            &mut size,
            std::ptr::null_mut(),
            0,
        )
    };
    if ret != 0 {
        return Err(ProcError::Io(std::io::Error::last_os_error()));
    }

    buf.truncate(size);

    if buf.len() < 4 {
        return Ok(String::new());
    }

    // First 4 bytes = argc
    let argc = i32::from_ne_bytes(buf[0..4].try_into().unwrap()) as usize;

    // After argc: exec_path (NUL-terminated), then padding NULs, then args
    let mut pos = 4;

    // Skip exec_path
    while pos < buf.len() && buf[pos] != 0 {
        pos += 1;
    }

    // Skip NUL padding
    while pos < buf.len() && buf[pos] == 0 {
        pos += 1;
    }

    // Read argc arguments
    let mut args = Vec::new();
    let mut collected = 0;
    while pos < buf.len() && collected < argc {
        let start = pos;
        while pos < buf.len() && buf[pos] != 0 {
            pos += 1;
        }
        if let Ok(arg) = std::str::from_utf8(&buf[start..pos]) {
            if !arg.is_empty() {
                args.push(arg.to_string());
            }
        }
        pos += 1; // skip NUL
        collected += 1;
    }

    Ok(args.join(" "))
}

/// Parse /proc/net/tcp (and tcp6) to get active TCP connections.
#[cfg(target_os = "linux")]
pub fn get_tcp_connections() -> Result<Vec<TcpEntry>, ProcError> {
    let mut entries = Vec::new();

    // Parse /proc/net/tcp (IPv4)
    if let Ok(content) = std::fs::read_to_string("/proc/net/tcp") {
        for line in content.lines().skip(1) {
            if let Some(entry) = parse_tcp_line(line, false) {
                entries.push(entry);
            }
        }
    }

    // Parse /proc/net/tcp6 (IPv6)
    if let Ok(content) = std::fs::read_to_string("/proc/net/tcp6") {
        for line in content.lines().skip(1) {
            if let Some(entry) = parse_tcp_line(line, true) {
                entries.push(entry);
            }
        }
    }

    Ok(entries)
}

#[cfg(target_os = "macos")]
pub fn get_tcp_connections() -> Result<Vec<TcpEntry>, ProcError> {
    // Clear the inode-PID map
    if let Ok(mut map) = inode_pid_map().lock() {
        map.clear();
    }

    // Run lsof to get TCP connections
    let output = std::process::Command::new("lsof")
        .args(["-i", "tcp", "-P", "-n", "-F", "pcnT"])
        .output()
        .map_err(ProcError::Io)?;

    if !output.status.success() && output.stdout.is_empty() {
        return Ok(vec![]);
    }

    let stdout = String::from_utf8_lossy(&output.stdout);
    let mut entries = Vec::new();
    let mut current_pid: u32 = 0;
    let mut _current_cmd = String::new();
    let mut synthetic_inode: u64 = 1;
    let uid = unsafe { libc::getuid() };

    for line in stdout.lines() {
        if line.is_empty() { continue; }

        let first_char = line.chars().next().unwrap_or(' ');
        match first_char {
            'p' => {
                // PID line
                current_pid = line[1..].parse().unwrap_or(0);
            }
            'c' => {
                // Command name
                _current_cmd = line[1..].to_string();
            }
            'n' => {
                // Network name: parse connection endpoints
                let name = &line[1..];
                if let Some(entry) = parse_lsof_connection(name, current_pid, uid, synthetic_inode) {
                    // Store in inode-PID map
                    if let Ok(mut map) = inode_pid_map().lock() {
                        map.insert(synthetic_inode, current_pid);
                    }
                    entries.push(entry);
                    synthetic_inode += 1;
                }
            }
            'T' => {
                // TCP state -- update the last entry if present
                if let Some(last) = entries.last_mut() {
                    if line.starts_with("TST=") {
                        last.state = tcp_state_from_str(&line[4..]);
                    }
                }
            }
            _ => {}
        }
    }

    Ok(entries)
}

#[cfg(not(any(target_os = "linux", target_os = "macos")))]
pub fn get_tcp_connections() -> Result<Vec<TcpEntry>, ProcError> {
    Ok(vec![])
}

/// Parse a single line from /proc/net/tcp or /proc/net/tcp6.
#[cfg(target_os = "linux")]
fn parse_tcp_line(line: &str, _is_v6: bool) -> Option<TcpEntry> {
    let fields: Vec<&str> = line.split_whitespace().collect();
    if fields.len() < 10 {
        return None;
    }

    // fields[1] = local_address (hex_ip:hex_port)
    // fields[2] = rem_address (hex_ip:hex_port)
    // fields[3] = state (hex)
    // fields[7] = uid
    // fields[9] = inode

    let (local_addr, local_port) = parse_addr_port(fields[1])?;
    let (remote_addr, remote_port) = parse_addr_port(fields[2])?;

    let state = u8::from_str_radix(fields[3], 16).ok()?;
    let uid: u32 = fields[7].parse().ok()?;
    let inode: u64 = fields[9].parse().ok()?;

    Some(TcpEntry {
        local_addr,
        local_port,
        remote_addr,
        remote_port,
        state,
        inode,
        uid,
    })
}

/// Parse "HEXIP:HEXPORT" into (ip_string, port).
#[cfg(target_os = "linux")]
fn parse_addr_port(s: &str) -> Option<(String, u16)> {
    let parts: Vec<&str> = s.split(':').collect();
    if parts.len() != 2 {
        return None;
    }

    let addr = if parts[0].len() == 8 {
        hex_to_ipv4(parts[0])
    } else if parts[0].len() == 32 {
        hex_to_ipv6(parts[0])
    } else {
        return None;
    };

    let port = hex_to_port(parts[1]);
    Some((addr, port))
}

/// Convert a 32-char hex string to an IPv6 address string.
#[cfg(target_os = "linux")]
fn hex_to_ipv6(hex: &str) -> String {
    if hex.len() != 32 {
        return "::".to_string();
    }

    // /proc/net/tcp6 stores addresses as four 32-bit words in host byte order
    let mut groups = Vec::new();
    for i in 0..4 {
        let word_hex = &hex[i * 8..(i + 1) * 8];
        let val = u32::from_str_radix(word_hex, 16).unwrap_or(0);
        // Reverse byte order for each 32-bit word
        let reversed = val.swap_bytes();
        groups.push(format!("{:04x}", (reversed >> 16) & 0xFFFF));
        groups.push(format!("{:04x}", reversed & 0xFFFF));
    }

    // Check for IPv4-mapped IPv6 (::ffff:x.x.x.x)
    if groups[0] == "0000"
        && groups[1] == "0000"
        && groups[2] == "0000"
        && groups[3] == "0000"
        && groups[4] == "ffff"
        && groups[5] == "ffff"
    {
        // This heuristic won't always be right, but covers the common case
    }

    groups.join(":")
}

/// Map a socket inode to the PID that owns it.
/// Iterates /proc/[pid]/fd/* looking for `socket:[inode]`.
#[cfg(target_os = "linux")]
pub fn map_inode_to_pid(target_inode: u64) -> Option<u32> {
    let target = format!("socket:[{}]", target_inode);

    let proc_dir = std::fs::read_dir("/proc").ok()?;
    for entry in proc_dir.flatten() {
        let name = entry.file_name();
        let name_str = name.to_string_lossy();

        let pid: u32 = match name_str.parse() {
            Ok(p) => p,
            Err(_) => continue,
        };

        let fd_dir = format!("/proc/{}/fd", pid);
        let fd_entries = match std::fs::read_dir(&fd_dir) {
            Ok(entries) => entries,
            Err(_) => continue,
        };

        for fd_entry in fd_entries.flatten() {
            if let Ok(link) = std::fs::read_link(fd_entry.path()) {
                if link.to_string_lossy() == target {
                    return Some(pid);
                }
            }
        }
    }

    None
}

#[cfg(target_os = "macos")]
pub fn map_inode_to_pid(target_inode: u64) -> Option<u32> {
    if let Ok(map) = inode_pid_map().lock() {
        map.get(&target_inode).copied()
    } else {
        None
    }
}

#[cfg(not(any(target_os = "linux", target_os = "macos")))]
pub fn map_inode_to_pid(_target_inode: u64) -> Option<u32> {
    None
}

#[cfg(target_os = "macos")]
fn parse_lsof_connection(name: &str, _pid: u32, uid: u32, inode: u64) -> Option<TcpEntry> {
    // Format: "local_addr:port->remote_addr:port" or "*:port" (listener) or "addr:port" (no arrow)
    if let Some(arrow_pos) = name.find("->") {
        // Active connection
        let local = &name[..arrow_pos];
        let remote = &name[arrow_pos + 2..];

        let (local_addr, local_port) = parse_lsof_addr(local)?;
        let (remote_addr, remote_port) = parse_lsof_addr(remote)?;

        Some(TcpEntry {
            local_addr,
            local_port,
            remote_addr,
            remote_port,
            state: 0x01, // Default ESTABLISHED, updated by TST= line
            inode,
            uid,
        })
    } else if name.contains(':') {
        // Listener or half-open
        let (addr, port) = parse_lsof_addr(name)?;
        Some(TcpEntry {
            local_addr: addr,
            local_port: port,
            remote_addr: "0.0.0.0".to_string(),
            remote_port: 0,
            state: 0x0A, // LISTEN
            inode,
            uid,
        })
    } else {
        None
    }
}

#[cfg(target_os = "macos")]
fn parse_lsof_addr(s: &str) -> Option<(String, u16)> {
    // Handle IPv6: [addr]:port
    if s.starts_with('[') {
        let bracket_end = s.find(']')?;
        let addr = &s[1..bracket_end];
        let port_str = &s[bracket_end + 2..]; // skip "]:"
        let port: u16 = port_str.parse().ok()?;
        return Some((addr.to_string(), port));
    }

    // Handle IPv4 or *: find last colon (addr may contain dots but not colons)
    let colon = s.rfind(':')?;
    let addr = &s[..colon];
    let port: u16 = s[colon + 1..].parse().ok()?;

    let addr = if addr == "*" { "0.0.0.0".to_string() } else { addr.to_string() };
    Some((addr, port))
}

#[cfg(target_os = "macos")]
fn tcp_state_from_str(s: &str) -> u8 {
    match s.trim() {
        "ESTABLISHED" => 0x01,
        "SYN_SENT" => 0x02,
        "SYN_RECEIVED" | "SYN_RECV" => 0x03,
        "FIN_WAIT_1" | "FIN_WAIT1" => 0x04,
        "FIN_WAIT_2" | "FIN_WAIT2" => 0x05,
        "TIME_WAIT" => 0x06,
        "CLOSED" | "CLOSING" => 0x07,
        "CLOSE_WAIT" => 0x08,
        "LAST_ACK" => 0x09,
        "LISTEN" | "LISTENING" => 0x0A,
        _ => 0x00, // Unknown
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_hex_to_ipv4() {
        assert_eq!(hex_to_ipv4("0100007F"), "127.0.0.1");
        assert_eq!(hex_to_ipv4("00000000"), "0.0.0.0");
    }

    #[test]
    fn test_hex_to_port() {
        assert_eq!(hex_to_port("01BB"), 443);
        assert_eq!(hex_to_port("0050"), 80);
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn test_list_processes_includes_self() {
        let procs = list_all_processes().expect("should list processes");
        let my_pid = std::process::id();
        assert!(
            procs.iter().any(|p| p.pid == my_pid),
            "current process (pid={}) should be in the list",
            my_pid
        );
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn test_get_cmdline_self() {
        let my_pid = std::process::id();
        let cmdline = get_cmdline(my_pid).expect("should read own cmdline");
        // The test binary name should appear somewhere in the cmdline
        assert!(
            !cmdline.is_empty(),
            "cmdline for current process should not be empty"
        );
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn test_get_tcp_connections() {
        let result = get_tcp_connections();
        assert!(result.is_ok(), "get_tcp_connections should not error");
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn test_get_children_of_init() {
        let result = get_children(1);
        assert!(result.is_ok(), "get_children(1) should not error");
        // init/systemd typically has children, but in containers it might not
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn test_macos_get_tcp_connections() {
        let result = get_tcp_connections();
        assert!(result.is_ok(), "get_tcp_connections should not error on macOS");
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn test_macos_get_tcp_connections_has_entries() {
        let listener = std::net::TcpListener::bind("127.0.0.1:0").expect("bind");
        let _addr = listener.local_addr().expect("local addr");
        let conns = get_tcp_connections().expect("connections");
        // On a typical macOS system there should be TCP connections
        // (the test runner itself has connections)
        assert!(!conns.is_empty(), "should have at least one TCP entry");
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn test_macos_map_inode_to_pid() {
        let conns = get_tcp_connections().expect("connections");
        if let Some(entry) = conns.first() {
            if entry.inode > 0 {
                let pid = map_inode_to_pid(entry.inode);
                assert!(pid.is_some(), "inode should map to a PID");
            }
        }
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn test_macos_tcp_state_mapping() {
        assert_eq!(tcp_state_from_str("ESTABLISHED"), 0x01);
        assert_eq!(tcp_state_from_str("LISTEN"), 0x0A);
        assert_eq!(tcp_state_from_str("CLOSE_WAIT"), 0x08);
        assert_eq!(tcp_state_from_str("TIME_WAIT"), 0x06);
        assert_eq!(tcp_state_from_str("UNKNOWN"), 0x00);
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn test_macos_parse_lsof_addr() {
        let (addr, port) = parse_lsof_addr("192.168.1.5:52000").unwrap();
        assert_eq!(addr, "192.168.1.5");
        assert_eq!(port, 52000);

        let (addr, port) = parse_lsof_addr("*:8080").unwrap();
        assert_eq!(addr, "0.0.0.0");
        assert_eq!(port, 8080);

        let (addr, port) = parse_lsof_addr("[::1]:443").unwrap();
        assert_eq!(addr, "::1");
        assert_eq!(port, 443);
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn test_macos_parse_lsof_connection() {
        let entry = parse_lsof_connection("192.168.1.5:52000->93.184.216.34:443", 1234, 501, 1).unwrap();
        assert_eq!(entry.local_addr, "192.168.1.5");
        assert_eq!(entry.local_port, 52000);
        assert_eq!(entry.remote_addr, "93.184.216.34");
        assert_eq!(entry.remote_port, 443);
        assert_eq!(entry.state, 0x01);

        let entry = parse_lsof_connection("*:8080", 1234, 501, 2).unwrap();
        assert_eq!(entry.local_addr, "0.0.0.0");
        assert_eq!(entry.local_port, 8080);
        assert_eq!(entry.state, 0x0A);
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn test_macos_list_all_processes() {
        let procs = list_all_processes().expect("should list processes");
        assert!(!procs.is_empty(), "macOS should have processes");
        let my_pid = std::process::id();
        assert!(
            procs.iter().any(|p| p.pid == my_pid),
            "current process (pid={}) should be in the list",
            my_pid
        );
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn test_macos_get_cmdline_self() {
        let my_pid = std::process::id();
        let cmdline = get_cmdline(my_pid).expect("should read own cmdline");
        assert!(!cmdline.is_empty(), "cmdline should not be empty");
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn test_macos_get_children() {
        let child = std::process::Command::new("sleep")
            .arg("30")
            .spawn()
            .expect("spawn sleep");
        let child_pid = child.id();
        let my_pid = std::process::id();

        std::thread::sleep(std::time::Duration::from_millis(100));

        let children = get_children(my_pid).expect("get children");
        assert!(
            children.iter().any(|p| p.pid == child_pid),
            "spawned child (pid={}) should appear",
            child_pid
        );

        unsafe {
            libc::kill(child_pid as i32, libc::SIGKILL);
        }
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn test_macos_proc_info_fields() {
        let procs = list_all_processes().expect("list");
        let my_pid = std::process::id();
        let me = procs
            .iter()
            .find(|p| p.pid == my_pid)
            .expect("should find self");
        assert_eq!(me.pid, my_pid);
        assert!(me.ppid > 0);
        assert!(!me.name.is_empty());
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn test_macos_get_cmdline_nonexistent() {
        let result = get_cmdline(99_999_999);
        assert!(result.is_err());
    }
}
