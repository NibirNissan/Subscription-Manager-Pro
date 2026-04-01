import { useState, useRef } from "react";
import { useLocation } from "wouter";
import Papa from "papaparse";
import { Layout } from "@/components/layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { getAuthToken } from "@/lib/auth";
import {
  Upload, FileText, AlertCircle, CheckCircle2,
  ArrowLeft, Download, Info, XCircle,
} from "lucide-react";

const BASE_URL = import.meta.env.BASE_URL.replace(/\/$/, "");

const COLUMN_MAP = [
  { csv: "whatsappNumber", field: "WhatsApp Number", required: true, example: "01712345678", note: "Customer's WhatsApp / phone number" },
  { csv: "customerName", field: "Customer Name", required: true, example: "Rahim Uddin", note: "Full name of the customer" },
  { csv: "product", field: "Product / Service", required: true, example: "Netflix", note: "Service name (Netflix, Spotify, etc.)" },
  { csv: "gmail", field: "Account Email", required: false, example: "example@gmail.com", note: "Shared account email (for Netflix, Prime)" },
  { csv: "accountPassword", field: "Account Password", required: false, example: "Pass@123", note: "Shared account password" },
  { csv: "profileName", field: "Profile Name", required: false, example: "Rahim's Profile", note: "Profile name on shared account" },
  { csv: "deviceName", field: "Device Name", required: false, example: "Smart TV", note: "Device name (optional)" },
  { csv: "startDate", field: "Start Date", required: false, example: "2025-01-01", note: "Format: YYYY-MM-DD (defaults to today)" },
  { csv: "expiryDate", field: "Expiry Date", required: false, example: "2025-02-01", note: "Format: YYYY-MM-DD (if omitted, calculated from duration)" },
  { csv: "durationMonths", field: "Duration (months)", required: false, example: "1", note: "Used if expiryDate is not provided" },
  { csv: "price", field: "Price (৳)", required: false, example: "280", note: "Amount paid in BDT" },
];

const SAMPLE_CSV = `whatsappNumber,customerName,product,gmail,accountPassword,profileName,startDate,expiryDate,price
01712345678,Rahim Uddin,Netflix,shared@gmail.com,Pass@123,Rahim,2025-01-01,2025-02-01,280
01898765432,Karim Ahmed,Spotify,,,, 2025-01-15,2025-02-15,150
01600112233,Nasrin Begum,Canva,,,,,2025-02-10,200`;

type ParsedRow = Record<string, string>;
type ImportResult = { total: number; succeeded: number; failed: number; errors: Array<{ row: number; reason: string }> };

export default function ImportSubscriptions() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [parsedRows, setParsedRows] = useState<ParsedRow[]>([]);
  const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
  const [fileName, setFileName] = useState("");
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [parseError, setParseError] = useState("");

  function downloadSample() {
    const blob = new Blob([SAMPLE_CSV], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "subspot-import-template.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleFile(file: File) {
    if (!file.name.endsWith(".csv")) {
      setParseError("Please upload a .csv file.");
      return;
    }
    setParseError("");
    setResult(null);
    setFileName(file.name);

    Papa.parse<ParsedRow>(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        if (!results.data || results.data.length === 0) {
          setParseError("The CSV file appears to be empty or has no valid rows.");
          setParsedRows([]);
          return;
        }
        setCsvHeaders(results.meta.fields || []);
        setParsedRows(results.data);
      },
      error: (err) => {
        setParseError(`Failed to parse CSV: ${err.message}`);
        setParsedRows([]);
      },
    });
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  }

  async function handleImport() {
    if (!parsedRows.length) return;

    setImporting(true);
    setProgress(10);
    setResult(null);

    try {
      setProgress(40);
      const res = await fetch(`${BASE_URL}/api/subscriptions/bulk-import`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${getAuthToken()}`,
        },
        body: JSON.stringify({ rows: parsedRows }),
      });

      setProgress(80);
      const data = await res.json();

      if (!res.ok) {
        toast({ title: "Import failed", description: data.error || "Server error", variant: "destructive" });
        return;
      }

      setProgress(100);
      setResult(data);
      toast({
        title: data.failed === 0 ? "Import complete!" : "Import done with some errors",
        description: `${data.succeeded} imported, ${data.failed} failed`,
        variant: data.failed === 0 ? "default" : "destructive",
      });
    } catch {
      toast({ title: "Network error", description: "Could not reach the server. Please try again.", variant: "destructive" });
    } finally {
      setImporting(false);
    }
  }

  const previewRows = parsedRows.slice(0, 5);
  const totalRows = parsedRows.length;

  return (
    <Layout>
      <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto space-y-6">

        {/* Header */}
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" className="text-slate-400 hover:text-white" onClick={() => setLocation("/")}>
            <ArrowLeft size={18} />
          </Button>
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">Import Subscriptions</h1>
            <p className="text-muted-foreground text-sm mt-0.5">Upload a CSV file to bulk-import customer subscriptions into your account.</p>
          </div>
        </div>

        {/* Column Mapping Guide */}
        <Card className="bg-slate-900/60 border-slate-800">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Info size={16} className="text-indigo-400" />
              CSV Column Reference
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0 pb-0">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-800">
                    <th className="text-left px-4 py-2.5 text-slate-400 font-semibold uppercase tracking-wider">CSV Column Name</th>
                    <th className="text-left px-4 py-2.5 text-slate-400 font-semibold uppercase tracking-wider">Database Field</th>
                    <th className="text-left px-4 py-2.5 text-slate-400 font-semibold uppercase tracking-wider hidden sm:table-cell">Example</th>
                    <th className="text-left px-4 py-2.5 text-slate-400 font-semibold uppercase tracking-wider hidden md:table-cell">Notes</th>
                    <th className="px-4 py-2.5 text-slate-400 font-semibold uppercase tracking-wider">Required</th>
                  </tr>
                </thead>
                <tbody>
                  {COLUMN_MAP.map((col, i) => (
                    <tr key={col.csv} className={`border-b border-slate-800/50 ${i % 2 === 0 ? "bg-slate-900/30" : ""}`}>
                      <td className="px-4 py-2.5">
                        <code className="text-indigo-300 font-mono bg-indigo-500/10 px-1.5 py-0.5 rounded text-[11px]">{col.csv}</code>
                      </td>
                      <td className="px-4 py-2.5 text-slate-300 font-medium">{col.field}</td>
                      <td className="px-4 py-2.5 text-slate-500 hidden sm:table-cell font-mono">{col.example}</td>
                      <td className="px-4 py-2.5 text-slate-500 hidden md:table-cell">{col.note}</td>
                      <td className="px-4 py-2.5 text-center">
                        {col.required
                          ? <Badge className="bg-red-500/15 text-red-400 border-red-500/30 text-[10px]">Required</Badge>
                          : <Badge className="bg-slate-800 text-slate-500 border-slate-700 text-[10px]">Optional</Badge>
                        }
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="px-4 py-3 border-t border-slate-800 flex items-center justify-between gap-3">
              <p className="text-[11px] text-slate-500">
                Column names are flexible — the importer also accepts snake_case variants (e.g. <code className="text-slate-400">whatsapp_number</code>, <code className="text-slate-400">expiry_date</code>).
              </p>
              <Button variant="outline" size="sm" className="gap-1.5 shrink-0 text-xs border-indigo-500/30 text-indigo-300 hover:bg-indigo-500/10" onClick={downloadSample}>
                <Download size={13} /> Download Template
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Upload Zone */}
        <Card className="bg-slate-900/60 border-slate-800">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Upload size={16} className="text-indigo-400" />
              Upload CSV File
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div
              className={`relative border-2 border-dashed rounded-xl p-10 text-center cursor-pointer transition-colors
                ${parsedRows.length > 0 ? "border-indigo-500/60 bg-indigo-500/5" : "border-slate-700 hover:border-indigo-500/50 hover:bg-indigo-500/5"}`}
              onDrop={handleDrop}
              onDragOver={(e) => e.preventDefault()}
              onClick={() => fileInputRef.current?.click()}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv"
                className="hidden"
                onChange={(e) => { if (e.target.files?.[0]) handleFile(e.target.files[0]); }}
              />
              {parsedRows.length > 0 ? (
                <div className="flex flex-col items-center gap-2">
                  <FileText size={32} className="text-indigo-400" />
                  <p className="font-semibold text-white">{fileName}</p>
                  <p className="text-slate-400 text-sm">{totalRows} rows ready to import</p>
                  <p className="text-slate-600 text-xs mt-1">Click to replace file</p>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-2">
                  <Upload size={32} className="text-slate-600" />
                  <p className="text-slate-300 font-medium">Drop your CSV here or click to browse</p>
                  <p className="text-slate-600 text-sm">Accepts .csv files only</p>
                </div>
              )}
            </div>

            {parseError && (
              <div className="flex items-center gap-2 text-red-400 text-sm bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2.5">
                <AlertCircle size={15} className="shrink-0" /> {parseError}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Preview Table */}
        {parsedRows.length > 0 && !result && (
          <Card className="bg-slate-900/60 border-slate-800">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base flex items-center gap-2">
                  <FileText size={16} className="text-emerald-400" />
                  Preview — First {Math.min(5, totalRows)} of {totalRows} Rows
                </CardTitle>
                <Badge className="bg-emerald-500/15 text-emerald-400 border-emerald-500/30 text-xs">
                  {totalRows} total rows
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-800">
                      <th className="text-left px-3 py-2.5 text-slate-500 font-semibold w-10">#</th>
                      {csvHeaders.map((h) => (
                        <th key={h} className="text-left px-3 py-2.5 text-slate-400 font-semibold whitespace-nowrap">
                          <span className="text-slate-500">CSV: </span>
                          <code className="text-indigo-300 font-mono">{h}</code>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {previewRows.map((row, i) => (
                      <tr key={i} className={`border-b border-slate-800/40 ${i % 2 === 0 ? "bg-slate-900/30" : ""}`}>
                        <td className="px-3 py-2 text-slate-600 font-mono">{i + 1}</td>
                        {csvHeaders.map((h) => (
                          <td key={h} className="px-3 py-2 text-slate-300 max-w-[160px] truncate" title={row[h]}>
                            {row[h] || <span className="text-slate-700 italic">empty</span>}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Column match hints */}
              <div className="px-4 py-3 border-t border-slate-800 space-y-1">
                <p className="text-[11px] text-slate-500 font-semibold uppercase tracking-wider mb-2">Column Mapping Preview</p>
                <div className="flex flex-wrap gap-2">
                  {csvHeaders.map((h) => {
                    const match = COLUMN_MAP.find(c =>
                      c.csv === h ||
                      c.csv === h.replace(/_([a-z])/g, (_, l) => l.toUpperCase()) ||
                      h === c.csv.replace(/([A-Z])/g, "_$1").toLowerCase()
                    );
                    return (
                      <div key={h} className={`flex items-center gap-1.5 px-2 py-1 rounded-lg text-[11px] border ${match ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-300" : "bg-slate-800 border-slate-700 text-slate-500"}`}>
                        <code className="font-mono">{h}</code>
                        <span className="text-slate-600">→</span>
                        <span>{match ? match.field : "Unrecognized (ignored)"}</span>
                        {match?.required && <span className="text-red-400 font-bold">*</span>}
                      </div>
                    );
                  })}
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Import Button + Progress */}
        {parsedRows.length > 0 && !result && (
          <div className="space-y-3">
            {importing && (
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs text-slate-400">
                  <span>Importing {totalRows} records…</span>
                  <span>{progress}%</span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-2 bg-indigo-500 rounded-full transition-all duration-500"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </div>
            )}
            <div className="flex gap-2">
              <Button
                className="flex-1 gap-2 font-semibold py-5 text-base"
                onClick={handleImport}
                disabled={importing}
              >
                {importing ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    Importing {totalRows} rows…
                  </>
                ) : (
                  <>
                    <Upload size={16} />
                    Import {totalRows} Subscription{totalRows !== 1 ? "s" : ""}
                  </>
                )}
              </Button>
              <Button
                variant="outline"
                className="gap-2 border-slate-700 text-slate-400 hover:text-white"
                onClick={() => { setParsedRows([]); setCsvHeaders([]); setFileName(""); setResult(null); if (fileInputRef.current) fileInputRef.current.value = ""; }}
                disabled={importing}
              >
                Clear
              </Button>
            </div>
          </div>
        )}

        {/* Result Summary */}
        {result && (
          <Card className={`border ${result.failed === 0 ? "border-emerald-500/30 bg-emerald-500/5" : "border-amber-500/30 bg-amber-500/5"}`}>
            <CardContent className="p-6 space-y-4">
              <div className="flex items-center gap-3">
                {result.failed === 0 ? (
                  <CheckCircle2 size={28} className="text-emerald-400 shrink-0" />
                ) : (
                  <AlertCircle size={28} className="text-amber-400 shrink-0" />
                )}
                <div>
                  <p className={`text-lg font-bold ${result.failed === 0 ? "text-emerald-300" : "text-amber-300"}`}>
                    {result.failed === 0 ? "Import Complete!" : "Import Done With Errors"}
                  </p>
                  <p className="text-slate-400 text-sm">
                    {result.succeeded} of {result.total} subscription{result.total !== 1 ? "s" : ""} imported successfully.
                    {result.failed > 0 && ` ${result.failed} row${result.failed !== 1 ? "s" : ""} failed.`}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-xl bg-slate-900/60 border border-slate-800 p-3 text-center">
                  <p className="text-2xl font-bold text-white font-mono">{result.total}</p>
                  <p className="text-xs text-slate-500 mt-0.5">Total Rows</p>
                </div>
                <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-3 text-center">
                  <p className="text-2xl font-bold text-emerald-300 font-mono">{result.succeeded}</p>
                  <p className="text-xs text-emerald-600 mt-0.5">Succeeded</p>
                </div>
                <div className={`rounded-xl p-3 text-center border ${result.failed > 0 ? "bg-red-500/10 border-red-500/25" : "bg-slate-900/60 border-slate-800"}`}>
                  <p className={`text-2xl font-bold font-mono ${result.failed > 0 ? "text-red-400" : "text-slate-600"}`}>{result.failed}</p>
                  <p className={`text-xs mt-0.5 ${result.failed > 0 ? "text-red-600" : "text-slate-600"}`}>Failed</p>
                </div>
              </div>

              {result.errors.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Failed Rows</p>
                  <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                    {result.errors.map((e, i) => (
                      <div key={i} className="flex items-start gap-2 bg-red-500/8 border border-red-500/20 rounded-lg px-3 py-2 text-xs">
                        <XCircle size={13} className="text-red-400 shrink-0 mt-0.5" />
                        <span className="text-slate-400">
                          <span className="text-red-400 font-semibold">Row {e.row}:</span> {e.reason}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex gap-2 pt-1">
                <Button className="flex-1 gap-2" onClick={() => setLocation("/")}>
                  <CheckCircle2 size={15} /> Go to Dashboard
                </Button>
                <Button
                  variant="outline"
                  className="gap-2 border-slate-700 text-slate-400 hover:text-white"
                  onClick={() => { setParsedRows([]); setCsvHeaders([]); setFileName(""); setResult(null); setProgress(0); if (fileInputRef.current) fileInputRef.current.value = ""; }}
                >
                  Import More
                </Button>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </Layout>
  );
}
