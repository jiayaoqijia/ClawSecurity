use serde::{Deserialize, Serialize};
use thiserror::Error;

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

#[cfg(not(target_os = "linux"))]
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

/// Get child processes of a given parent PID.
#[cfg(target_os = "linux")]
pub fn get_children(ppid: u32) -> Result<Vec<ProcInfo>, ProcError> {
    let all = list_all_processes()?;
    Ok(all.into_iter().filter(|p| p.ppid == ppid).collect())
}

#[cfg(not(target_os = "linux"))]
pub fn get_children(_ppid: u32) -> Result<Vec<ProcInfo>, ProcError> {
    Ok(vec![])
}

/// Read the command line of a process.
#[cfg(target_os = "linux")]
pub fn get_cmdline(pid: u32) -> Result<String, ProcError> {
    read_cmdline(pid)
}

#[cfg(not(target_os = "linux"))]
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

#[cfg(not(target_os = "linux"))]
pub fn get_tcp_connections() -> Result<Vec<TcpEntry>, ProcError> {
    Ok(vec![])
}

/// Parse a single line from /proc/net/tcp or /proc/net/tcp6.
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

#[cfg(not(target_os = "linux"))]
pub fn map_inode_to_pid(_target_inode: u64) -> Option<u32> {
    None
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
}
