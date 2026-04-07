import { useState, useRef, useCallback } from "react";
import { useLocation } from "wouter";
import Papa from "papaparse";
import { Layout } from "@/components/layout";
import { useCurrency } from "@/contexts/currency-context";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { getAuthToken } from "@/lib/auth";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Upload, FileText, AlertCircle, CheckCircle2,
  ArrowLeft, Download, Info, XCircle, AlertTriangle, RefreshCw,
} from "lucide-react";

const BASE_URL = import.meta.env.BASE_URL.replace(/\/$/, "");
const IMPORT_BATCH_SIZE = 5;

const COLUMN_MAP = [
  { csv: "whatsappNumber", field: "WhatsApp Number", required: true,  example: "01712345678",      note: "Customer's WhatsApp / phone number" },
  { csv: "customerName",   field: "Customer Name",   required: true,  example: "Rahim Uddin",       note: "Full name of the customer" },
  { csv: "product",        field: "Product / Service",required: true, example: "Netflix",            note: "Service name (Netflix, Spotify, etc.)" },
  { csv: "gmail",          field: "Account Email",    required: false, example: "example@gmail.com", note: "Shared account email (for Netflix, Prime)" },
  { csv: "accountPassword",field: "Account Password", required: false, example: "Pass@123",          note: "Shared account password" },
  { csv: "profileName",    field: "Profile Name",     required: false, example: "Rahim's Profile",   note: "Profile name on shared account" },
  { csv: "deviceName",     field: "Device Name",      required: false, example: "Smart TV",           note: "Device name (optional)" },
  { csv: "startDate",      field: "Start Date",        required: false, example: "2025-01-01",        note: "Format: YYYY-MM-DD (defaults to today)" },
  { csv: "expiryDate",     field: "Expiry Date",       required: false, example: "2025-02-01",        note: "Format: YYYY-MM-DD" },
  { csv: "durationMonths", field: "Duration (months)", required: false, example: "1",                 note: "Used if expiryDate is not provided" },
  { csv: "price",          field: "Price",                    required: false, example: "280",               note: "Amount paid" },
];

const FIELD_ALIASES: Record<string, string[]> = {
  whatsappNumber: ["whatsapp", "phone", "mobile", "number", "contact", "whatsapp_number", "phone_number", "mobile_number", "contact_number", "tel", "cell", "phonenumber", "wp", "wa"],
  customerName:   ["name", "customer", "customer_name", "full_name", "fullname", "client", "client_name", "subscriber", "subscriber_name", "customername"],
  product:        ["product", "service", "subscription", "plan", "category", "product_name", "service_name", "item"],
  gmail:          ["email", "gmail", "account", "account_email", "username", "mail", "account_mail", "emailaddress"],
  accountPassword:["password", "pass", "pwd", "account_password", "passwd", "accountpassword"],
  profileName:    ["profile", "profile_name", "slot", "slot_name", "profilename"],
  deviceName:     ["device", "device_name", "devicename"],
  startDate:      ["start", "start_date", "begin", "begin_date", "from", "activation_date", "startdate", "joindate", "joined"],
  expiryDate:     ["expiry", "expiry_date", "end", "end_date", "expire", "expires", "due_date", "renewal_date", "expirydate", "expiredate", "duedate", "expiration"],
  durationMonths: ["duration", "months", "period", "duration_months", "durationmonths", "month"],
  price:          ["price", "amount", "cost", "fee", "payment", "paid", "charge", "rate", "taka"],
};

const SAMPLE_CSV = `whatsappNumber,customerName,product,gmail,accountPassword,profileName,startDate,expiryDate,price
01712345678,Rahim Uddin,Netflix,shared@gmail.com,Pass@123,Rahim,2025-01-01,2025-02-01,280
01898765432,Karim Ahmed,Spotify,,,, 2025-01-15,2025-02-15,150
01600112233,Nasrin Begum,Canva,,,,,2025-02-10,200`;

type ParsedRow   = Record<string, string>;
type ImportResult = { total: number; succeeded: number; failed: number; errors: Array<{ row: number; reason: string }> };
type ValidationWarning = { rows: number[]; message: string; field: string };

function fuzzyMatch(header: string): string {
  const h = header.trim().toLowerCase().replace(/[\s\-]/g, "_");
  const direct = COLUMN_MAP.find(c =>
    c.csv === header ||
    c.csv === header.replace(/_([a-z])/g, (_, l) => l.toUpperCase()) ||
    header === c.csv.replace(/([A-Z])/g, "_$1").toLowerCase()
  );
  if (direct) return direct.csv;
  for (const [fieldKey, aliases] of Object.entries(FIELD_ALIASES)) {
    if (aliases.some(a => a === h || a === h.replace(/_/g, "") || h.includes(a) || a.includes(h))) {
      return fieldKey;
    }
  }
  return "";
}

function normalizeDate(value: string): string {
  if (!value || !value.trim()) return "";
  const v = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  const dmy = v.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})$/);
  if (dmy) {
    const [, d, m, y] = dmy;
    return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }
  const dmyShort = v.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2})$/);
  if (dmyShort) {
    const [, d, m, y] = dmyShort;
    const fullYear = parseInt(y) > 50 ? `19${y}` : `20${y}`;
    return `${fullYear}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }
  const parsed = new Date(v);
  if (!isNaN(parsed.getTime())) return parsed.toISOString().split("T")[0];
  return v;
}

function applyMapping(row: ParsedRow, mapping: Record<string, string>): ParsedRow {
  const out: ParsedRow = {};
  for (const [csvKey, value] of Object.entries(row)) {
    const fieldKey = mapping[csvKey] || csvKey;
    if (fieldKey) {
      const isDate = fieldKey === "startDate" || fieldKey === "expiryDate";
      out[fieldKey] = isDate ? normalizeDate(value) : value;
    }
  }
  return out;
}

export default function ImportSubscriptions() {
  const { symbol } = useCurrency();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [parsedRows, setParsedRows]     = useState<ParsedRow[]>([]);
  const [csvHeaders, setCsvHeaders]     = useState<string[]>([]);
  const [fileName, setFileName]         = useState("");
  const [parseError, setParseError]     = useState("");
  const [result, setResult]             = useState<ImportResult | null>(null);

  const [columnMapping, setColumnMapping]   = useState<Record<string, string>>({});
  const [remapTarget, setRemapTarget]       = useState<string | null>(null);

  const [warnings, setWarnings]         = useState<ValidationWarning[]>([]);
  const [invalidRows, setInvalidRows]   = useState<Set<number>>(new Set());

  const [importing, setImporting]       = useState(false);
  const [liveDone, setLiveDone]         = useState(0);
  const [liveFailed, setLiveFailed]     = useState(0);
  const [liveTotal, setLiveTotal]       = useState(0);

  function downloadSample() {
    const blob = new Blob([SAMPLE_CSV], { type: "text/csv" });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement("a");
    a.href = url; a.download = "subspot-import-template.csv"; a.click();
    URL.revokeObjectURL(url);
  }

  const validate = useCallback((rows: ParsedRow[], mapping: Record<string, string>) => {
    const requiredFields = COLUMN_MAP.filter(c => c.required).map(c => c.csv);
    const warnMap: Record<string, number[]> = {};
    const bad = new Set<number>();
    rows.forEach((row, i) => {
      const mapped = applyMapping(row, mapping);
      requiredFields.forEach(field => {
        const v = mapped[field]?.trim();
        if (!v) {
          const label = COLUMN_MAP.find(c => c.csv === field)?.field || field;
          if (!warnMap[label]) warnMap[label] = [];
          warnMap[label].push(i + 1);
          bad.add(i);
        }
      });
    });
    const ws: ValidationWarning[] = Object.entries(warnMap).map(([label, rows]) => ({
      field: label, rows, message: `Missing "${label}" in row${rows.length > 1 ? "s" : ""} ${rows.slice(0, 6).join(", ")}${rows.length > 6 ? ` +${rows.length - 6} more` : ""}. These will be skipped.`,
    }));
    setWarnings(ws);
    setInvalidRows(bad);
  }, []);

  function handleFile(file: File) {
    if (!file.name.endsWith(".csv")) { setParseError("Please upload a .csv file."); return; }
    setParseError(""); setResult(null); setFileName(file.name);
    setLiveDone(0); setLiveFailed(0);
    Papa.parse<ParsedRow>(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        if (!results.data?.length) { setParseError("The CSV file appears to be empty or has no valid rows."); setParsedRows([]); return; }
        const headers = results.meta.fields || [];
        const initialMapping: Record<string, string> = {};
        headers.forEach(h => { initialMapping[h] = fuzzyMatch(h); });
        setCsvHeaders(headers);
        setParsedRows(results.data);
        setColumnMapping(initialMapping);
        validate(results.data, initialMapping);
      },
      error: (err) => { setParseError(`Failed to parse CSV: ${err.message}`); setParsedRows([]); },
    });
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  }

  function updateMapping(csvHeader: string, newFieldKey: string) {
    const next = { ...columnMapping, [csvHeader]: newFieldKey === "__ignore__" ? "" : newFieldKey };
    setColumnMapping(next);
    setRemapTarget(null);
    validate(parsedRows, next);
  }

  async function handleImport() {
    if (!parsedRows.length) return;
    const validRows = parsedRows
      .map((row, i) => ({ row, i }))
      .filter(({ i }) => !invalidRows.has(i))
      .map(({ row }) => applyMapping(row, columnMapping));

    if (!validRows.length) {
      toast({ title: "Nothing to import", description: "All rows have validation errors.", variant: "destructive" });
      return;
    }

    setImporting(true);
    setLiveDone(0); setLiveFailed(0);
    setLiveTotal(validRows.length);
    setResult(null);

    const allErrors: ImportResult["errors"] = [];
    let succeeded = 0;
    let failed = 0;

    const chunks: ParsedRow[][] = [];
    for (let i = 0; i < validRows.length; i += IMPORT_BATCH_SIZE) {
      chunks.push(validRows.slice(i, i + IMPORT_BATCH_SIZE));
    }

    let rowOffset = 0;
    for (const chunk of chunks) {
      try {
        const res = await fetch(`${BASE_URL}/api/subscriptions/bulk-import`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${getAuthToken()}` },
          body: JSON.stringify({ rows: chunk }),
        });
        const data = await res.json();
        if (res.ok) {
          succeeded += data.succeeded ?? chunk.length;
          failed    += data.failed ?? 0;
          if (data.errors?.length) {
            allErrors.push(...data.errors.map((e: any) => ({ ...e, row: e.row + rowOffset })));
          }
        } else {
          failed += chunk.length;
          allErrors.push(...chunk.map((_, ci) => ({ row: rowOffset + ci + 1, reason: data.error || "Server error" })));
        }
      } catch {
        failed += chunk.length;
        allErrors.push(...chunk.map((_, ci) => ({ row: rowOffset + ci + 1, reason: "Network error" })));
      }
      rowOffset += chunk.length;
      setLiveDone(succeeded);
      setLiveFailed(failed);
    }

    const finalResult: ImportResult = { total: validRows.length, succeeded, failed, errors: allErrors };
    setResult(finalResult);
    setImporting(false);
    toast({
      title: failed === 0 ? "Import complete!" : "Import done with some errors",
      description: `${succeeded} imported, ${failed} failed`,
      variant: failed === 0 ? "default" : "destructive",
    });
  }

  function clearAll() {
    setParsedRows([]); setCsvHeaders([]); setFileName(""); setResult(null);
    setWarnings([]); setInvalidRows(new Set()); setColumnMapping({});
    setLiveDone(0); setLiveFailed(0); setLiveTotal(0);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  const previewRows   = parsedRows.slice(0, 5);
  const totalRows     = parsedRows.length;
  const skippedCount  = invalidRows.size;
  const importableCount = totalRows - skippedCount;
  const progressPct   = liveTotal > 0 ? Math.round(((liveDone + liveFailed) / liveTotal) * 100) : 0;

  return (
    <Layout>
      <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto space-y-6">

        {/* Header */}
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" className="text-slate-400 hover:text-white" onClick={() => setLocation("/")}>
            <ArrowLeft size={18} />
          </Button>
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">Smart CSV Importer</h1>
            <p className="text-muted-foreground text-sm mt-0.5">Upload a CSV — auto-maps columns, validates data, and imports with real-time progress.</p>
          </div>
        </div>

        {/* Column Reference */}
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
                          : <Badge className="bg-slate-800 text-slate-500 border-slate-700 text-[10px]">Optional</Badge>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="px-4 py-3 border-t border-slate-800 flex items-center justify-between gap-3">
              <p className="text-[11px] text-slate-500">
                Fuzzy matching auto-recognizes variants like <code className="text-slate-400">phone</code>, <code className="text-slate-400">whatsapp</code>, <code className="text-slate-400">mobile</code> and many more. Unrecognized columns can be re-mapped manually.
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
              <input ref={fileInputRef} type="file" accept=".csv" className="hidden"
                onChange={(e) => { if (e.target.files?.[0]) handleFile(e.target.files[0]); }} />
              {parsedRows.length > 0 ? (
                <div className="flex flex-col items-center gap-2">
                  <FileText size={32} className="text-indigo-400" />
                  <p className="font-semibold text-white">{fileName}</p>
                  <p className="text-slate-400 text-sm">{totalRows} rows detected</p>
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

        {/* Preview + Mapping + Validation */}
        {parsedRows.length > 0 && !result && (
          <Card className="bg-slate-900/60 border-slate-800">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <FileText size={16} className="text-emerald-400" />
                  Preview — First {Math.min(5, totalRows)} of {totalRows} Rows
                </CardTitle>
                <div className="flex gap-2">
                  {skippedCount > 0 && (
                    <Badge className="bg-red-500/15 text-red-400 border-red-500/30 text-xs">{skippedCount} row{skippedCount !== 1 ? "s" : ""} will be skipped</Badge>
                  )}
                  <Badge className="bg-emerald-500/15 text-emerald-400 border-emerald-500/30 text-xs">{importableCount} importable</Badge>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {/* Validation Warnings */}
              {warnings.length > 0 && (
                <div className="px-4 pt-1 pb-3 space-y-1.5">
                  {warnings.map((w, i) => (
                    <div key={i} className="flex items-start gap-2 bg-amber-500/8 border border-amber-500/20 rounded-lg px-3 py-2 text-xs">
                      <AlertTriangle size={13} className="text-amber-400 shrink-0 mt-0.5" />
                      <span className="text-amber-300">{w.message}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Data Preview Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-800">
                      <th className="text-left px-3 py-2.5 text-slate-500 font-semibold w-10">#</th>
                      {csvHeaders.map((h) => (
                        <th key={h} className="text-left px-3 py-2.5 text-slate-400 font-semibold whitespace-nowrap">
                          <code className="text-indigo-300 font-mono">{h}</code>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {previewRows.map((row, i) => {
                      const isInvalid = invalidRows.has(i);
                      return (
                        <tr key={i} className={`border-b border-slate-800/40 ${isInvalid ? "bg-red-500/8" : i % 2 === 0 ? "bg-slate-900/30" : ""}`}>
                          <td className={`px-3 py-2 font-mono ${isInvalid ? "text-red-400" : "text-slate-600"}`}>
                            {isInvalid ? <AlertCircle size={11} className="inline mr-0.5 mb-0.5" /> : null}{i + 1}
                          </td>
                          {csvHeaders.map((h) => {
                            const fieldKey = columnMapping[h];
                            const isDate = fieldKey === "startDate" || fieldKey === "expiryDate";
                            const rawVal = row[h];
                            const displayVal = isDate && rawVal ? normalizeDate(rawVal) : rawVal;
                            const wasConverted = isDate && rawVal && displayVal !== rawVal;
                            return (
                              <td key={h} className="px-3 py-2 text-slate-300 max-w-[160px]" title={rawVal}>
                                <span className="truncate block">{displayVal || <span className="text-slate-700 italic">empty</span>}</span>
                                {wasConverted && <span className="text-indigo-400 text-[9px]">↻ converted</span>}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Column Mapping Panel */}
              <div className="px-4 py-3 border-t border-slate-800 space-y-2">
                <p className="text-[11px] text-slate-500 font-semibold uppercase tracking-wider">Column Mapping — click any badge to re-map</p>
                <div className="flex flex-wrap gap-2">
                  {csvHeaders.map((h) => {
                    const fieldKey = columnMapping[h];
                    const matchDef = COLUMN_MAP.find(c => c.csv === fieldKey);
                    const isRecognized = !!fieldKey;
                    const isRemapping = remapTarget === h;

                    return (
                      <div key={h} className="relative">
                        <button
                          onClick={() => setRemapTarget(isRemapping ? null : h)}
                          className={`flex items-center gap-1.5 px-2 py-1 rounded-lg text-[11px] border transition-all ${
                            isRecognized
                              ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-300 hover:bg-emerald-500/20"
                              : "bg-slate-800 border-slate-700 text-slate-400 hover:bg-slate-700"
                          }`}
                        >
                          <code className="font-mono">{h}</code>
                          <span className="text-slate-600">→</span>
                          <span className={isRecognized ? "text-emerald-400" : "text-slate-500"}>
                            {isRecognized ? (matchDef?.field || fieldKey) : "Unrecognized"}
                          </span>
                          {matchDef?.required && <span className="text-red-400 font-bold">*</span>}
                        </button>

                        {isRemapping && (
                          <div className="absolute top-full left-0 mt-1 z-50 w-52 rounded-xl overflow-hidden shadow-2xl border border-slate-700 bg-slate-900">
                            <p className="text-[10px] text-slate-500 px-3 pt-2 pb-1 uppercase tracking-wider font-semibold">Map "{h}" to:</p>
                            <div className="max-h-48 overflow-y-auto">
                              {COLUMN_MAP.map(c => (
                                <button
                                  key={c.csv}
                                  onClick={() => updateMapping(h, c.csv)}
                                  className={`w-full text-left px-3 py-2 text-xs hover:bg-indigo-500/15 transition-colors flex items-center justify-between gap-2 ${fieldKey === c.csv ? "bg-indigo-500/20 text-indigo-300" : "text-slate-300"}`}
                                >
                                  <span>{c.field}</span>
                                  {c.required && <span className="text-red-400 text-[10px]">required</span>}
                                </button>
                              ))}
                              <button
                                onClick={() => updateMapping(h, "__ignore__")}
                                className="w-full text-left px-3 py-2 text-xs hover:bg-slate-800 transition-colors text-slate-500 border-t border-slate-800"
                              >
                                Ignore this column
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Import Button + Live Progress */}
        {parsedRows.length > 0 && !result && (
          <div className="space-y-3">
            {importing && (
              <div className="rounded-xl border border-indigo-500/20 bg-indigo-500/5 p-4 space-y-3">
                <div className="flex items-center justify-between text-sm">
                  <div className="flex items-center gap-2">
                    <RefreshCw size={14} className="text-indigo-400 animate-spin" />
                    <span className="text-slate-300 font-medium">Importing in batches…</span>
                  </div>
                  <span className="font-bold text-indigo-300 tabular-nums">{liveDone + liveFailed} / {liveTotal}</span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-slate-800 overflow-hidden flex gap-0.5">
                  {liveDone > 0 && (
                    <div
                      className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                      style={{ width: `${(liveDone / liveTotal) * 100}%` }}
                    />
                  )}
                  {liveFailed > 0 && (
                    <div
                      className="h-full bg-red-500 rounded-full transition-all duration-300"
                      style={{ width: `${(liveFailed / liveTotal) * 100}%` }}
                    />
                  )}
                </div>
                <div className="flex gap-4 text-xs">
                  <span className="text-emerald-400 font-semibold">✓ {liveDone} succeeded</span>
                  {liveFailed > 0 && <span className="text-red-400 font-semibold">✗ {liveFailed} failed</span>}
                  <span className="text-slate-600">{liveTotal - liveDone - liveFailed} remaining</span>
                </div>
              </div>
            )}
            <div className="flex gap-2">
              <Button
                className="flex-1 gap-2 font-semibold py-5 text-base"
                onClick={handleImport}
                disabled={importing || importableCount === 0}
              >
                {importing ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    Importing… ({progressPct}%)
                  </>
                ) : (
                  <>
                    <Upload size={16} />
                    Import {importableCount} Subscription{importableCount !== 1 ? "s" : ""}
                    {skippedCount > 0 && <span className="text-xs opacity-70">({skippedCount} skipped)</span>}
                  </>
                )}
              </Button>
              <Button variant="outline" className="gap-2 border-slate-700 text-slate-400 hover:text-white" onClick={clearAll} disabled={importing}>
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
                {result.failed === 0
                  ? <CheckCircle2 size={28} className="text-emerald-400 shrink-0" />
                  : <AlertCircle size={28} className="text-amber-400 shrink-0" />}
                <div>
                  <p className={`text-lg font-bold ${result.failed === 0 ? "text-emerald-300" : "text-amber-300"}`}>
                    {result.failed === 0 ? "Import Complete!" : "Import Done With Errors"}
                  </p>
                  <p className="text-slate-400 text-sm">
                    Successfully imported <strong className="text-white">{result.succeeded}/{result.total}</strong>.
                    {result.failed > 0 && ` ${result.failed} failed due to missing or invalid data.`}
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
                <Button variant="outline" className="gap-2 border-slate-700 text-slate-400 hover:text-white" onClick={clearAll}>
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
