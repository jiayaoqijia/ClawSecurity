"use client";

import { useState, useMemo } from "react";
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  getFilteredRowModel,
  flexRender,
  type ColumnDef,
  type SortingState,
  type ColumnFiltersState,
} from "@tanstack/react-table";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SeverityBadge } from "@/components/severity-badge";
import { mockFindings, type Finding, type Severity } from "@/lib/mock-data";
import { ChevronDown, ChevronUp, ChevronsUpDown, FileCode } from "lucide-react";

const severityOrder: Record<Severity, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
};

const columns: ColumnDef<Finding>[] = [
  {
    accessorKey: "severity",
    header: "Severity",
    cell: ({ row }) => (
      <SeverityBadge severity={row.getValue("severity")} />
    ),
    sortingFn: (rowA, rowB) =>
      severityOrder[rowA.original.severity] -
      severityOrder[rowB.original.severity],
  },
  {
    accessorKey: "title",
    header: "Title",
    cell: ({ row }) => (
      <span className="font-medium">{row.getValue("title")}</span>
    ),
  },
  {
    accessorKey: "file",
    header: "File",
    cell: ({ row }) => (
      <span className="flex items-center gap-1 font-mono text-xs">
        <FileCode className="h-3 w-3" />
        {row.getValue("file")}
      </span>
    ),
  },
  {
    accessorKey: "line",
    header: "Line",
    cell: ({ row }) => (
      <span className="font-mono text-xs">{row.getValue("line")}</span>
    ),
  },
  {
    accessorKey: "engine",
    header: "Engine",
    cell: ({ row }) => (
      <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">
        {row.getValue("engine")}
      </span>
    ),
  },
  {
    accessorKey: "owasp",
    header: "OWASP",
    cell: ({ row }) => (
      <span className="text-xs text-muted-foreground">
        {row.getValue("owasp")}
      </span>
    ),
  },
];

export default function ScanResultsPage() {
  const [sorting, setSorting] = useState<SortingState>([
    { id: "severity", desc: false },
  ]);
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const [expandedRow, setExpandedRow] = useState<string | null>(null);

  const data = useMemo(() => mockFindings, []);

  const table = useReactTable({
    data,
    columns,
    onSortingChange: setSorting,
    onColumnFiltersChange: setColumnFilters,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    state: { sorting, columnFilters },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Scan Results</h1>
        <p className="text-muted-foreground">
          Findings for example/web-app
        </p>
      </div>

      <div className="flex items-center gap-2">
        <Input
          placeholder="Filter findings..."
          value={
            (table.getColumn("title")?.getFilterValue() as string) ?? ""
          }
          onChange={(event) =>
            table.getColumn("title")?.setFilterValue(event.target.value)
          }
          className="max-w-sm"
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>
            {data.length} findings
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              {table.getHeaderGroups().map((headerGroup) => (
                <TableRow key={headerGroup.id}>
                  {headerGroup.headers.map((header) => (
                    <TableHead
                      key={header.id}
                      className="cursor-pointer select-none"
                      onClick={header.column.getToggleSortingHandler()}
                    >
                      <div className="flex items-center gap-1">
                        {header.isPlaceholder
                          ? null
                          : flexRender(
                              header.column.columnDef.header,
                              header.getContext()
                            )}
                        {header.column.getIsSorted() === "asc" ? (
                          <ChevronUp className="h-3 w-3" />
                        ) : header.column.getIsSorted() === "desc" ? (
                          <ChevronDown className="h-3 w-3" />
                        ) : (
                          <ChevronsUpDown className="h-3 w-3 opacity-30" />
                        )}
                      </div>
                    </TableHead>
                  ))}
                </TableRow>
              ))}
            </TableHeader>
            <TableBody>
              {table.getRowModel().rows.length ? (
                table.getRowModel().rows.map((row) => (
                  <>
                    <TableRow
                      key={row.id}
                      className="cursor-pointer"
                      onClick={() =>
                        setExpandedRow(
                          expandedRow === row.original.id
                            ? null
                            : row.original.id
                        )
                      }
                    >
                      {row.getVisibleCells().map((cell) => (
                        <TableCell key={cell.id}>
                          {flexRender(
                            cell.column.columnDef.cell,
                            cell.getContext()
                          )}
                        </TableCell>
                      ))}
                    </TableRow>
                    {expandedRow === row.original.id && (
                      <TableRow key={`${row.id}-expanded`}>
                        <TableCell
                          colSpan={columns.length}
                          className="bg-muted/30 p-4"
                        >
                          <div className="space-y-2">
                            <p className="text-sm font-medium">
                              {row.original.title}
                            </p>
                            <p className="text-sm text-muted-foreground">
                              {row.original.description}
                            </p>
                            <div className="flex gap-4 text-xs text-muted-foreground">
                              <span>
                                File: {row.original.file}:
                                {row.original.line}
                              </span>
                              <span>Engine: {row.original.engine}</span>
                              <span>OWASP: {row.original.owasp}</span>
                            </div>
                          </div>
                        </TableCell>
                      </TableRow>
                    )}
                  </>
                ))
              ) : (
                <TableRow>
                  <TableCell
                    colSpan={columns.length}
                    className="h-24 text-center"
                  >
                    No findings match your filter.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
