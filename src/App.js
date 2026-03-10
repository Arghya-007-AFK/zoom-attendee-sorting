import { useState, useCallback, useRef } from "react";

function parseZoomCSV(rawText) {
  const lines = rawText.split(/\r?\n/);
  let section = null;
  let headers = [];
  const rows = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    if (line.startsWith("Attendee Details")) { section = "attendee"; continue; }
    if (line.startsWith("Host Details") || line.startsWith("Panelist Details") || line.startsWith("Other Attended")) {
      section = "other"; headers = []; continue;
    }
    if (!section || section !== "attendee") continue;

    const cols = parseCSVLine(line);
    if (headers.length === 0) { headers = cols.map(h => h.trim().toLowerCase()); continue; }
    if (cols.length < 5) continue;

    const obj = {};
    headers.forEach((h, idx) => { obj[h] = (cols[idx] || "").trim(); });
    if (obj["attended"] !== "Yes" && obj["attended"] !== "No") continue;

    rows.push({
      attended: obj["attended"] || "",
      email: (obj["email"] || "").toLowerCase().trim(),
      phone: obj["phone"] || "",
      time: parseFloat(obj["time in session (minutes)"] || obj["time in session(minutes)"] || "0") || 0,
    });
  }
  return rows;
}

function parseCSVLine(line) {
  const result = []; let current = ""; let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') { inQuotes = !inQuotes; }
    else if (ch === "," && !inQuotes) { result.push(current); current = ""; }
    else { current += ch; }
  }
  result.push(current);
  return result;
}

function cleanPhone(raw) {
  const digits = (raw || "").replace(/\D/g, "");
  // RIGHT(B2,10) — take last 10 digits
  return digits.length > 10 ? digits.slice(-10) : digits;
}

function process(rows) {
  const stats = { totalRaw: rows.length, noRemoved: 0, duplicatesRemoved: 0, finalCount: 0 };
  const yes = rows.filter(r => r.attended === "Yes");
  stats.noRemoved = rows.length - yes.length;

  const map = new Map();
  for (const r of yes) {
    const key = r.email; if (!key) continue;
    if (map.has(key)) { map.get(key).time += r.time; stats.duplicatesRemoved++; }
    else { map.set(key, { attended: r.attended, email: r.email, phone: r.phone, time: r.time }); }
  }

  const cleaned = [...map.values()].map(r => ({ ...r, phone: cleanPhone(r.phone) }));
  stats.finalCount = cleaned.length;
  return { cleaned, stats };
}

function toCSV(rows) {
  const header = "Attended,Phone Number,Email,Time in Session (Minutes)";
  return [header, ...rows.map(r => `${r.attended},${r.phone},${r.email},${r.time}`)].join("\n");
}

const ACCENT = "#00FF94"; const DARK = "#0A0C10"; const SURFACE = "#111419"; const BORDER = "#1E2330";

const s = {
  app: { fontFamily: "'IBM Plex Mono','Courier New',monospace", background: DARK, minHeight: "100vh", color: "#C8D0E0" },
  hdr: { background: SURFACE, borderBottom: `1px solid ${BORDER}`, padding: "20px 32px", display: "flex", alignItems: "center", gap: "16px" },
  logo: { width: 36, height: 36, background: ACCENT, borderRadius: 6, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18 },
  main: { maxWidth: 980, margin: "0 auto", padding: "40px 32px" },
  dz: (d) => ({ border: `2px dashed ${d ? ACCENT : BORDER}`, borderRadius: 10, padding: "52px 32px", textAlign: "center", cursor: "pointer", transition: "all 0.2s", background: d ? "rgba(0,255,148,0.04)" : SURFACE }),
  badge: (c) => ({ display: "inline-block", background: c+"22", color: c, border: `1px solid ${c}44`, borderRadius: 4, padding: "2px 8px", fontSize: 11, fontWeight: 600, letterSpacing: "0.1em", textTransform: "uppercase" }),
  sg: { display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 16, margin: "28px 0" },
  sc: (c) => ({ background: SURFACE, border: `1px solid ${BORDER}`, borderTop: `3px solid ${c}`, borderRadius: 8, padding: "20px 18px" }),
  sv: (c) => ({ fontSize: 28, fontWeight: 700, color: c, letterSpacing: "-0.02em" }),
  sl: { fontSize: 10, color: "#5A6480", letterSpacing: "0.12em", textTransform: "uppercase", marginTop: 4 },
  btn: { background: ACCENT, color: "#000", border: "none", borderRadius: 6, padding: "12px 28px", fontSize: 12, fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase", cursor: "pointer" },
  btnO: { background: "transparent", color: ACCENT, border: `1px solid ${ACCENT}44`, borderRadius: 6, padding: "12px 28px", fontSize: 12, fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase", cursor: "pointer" },
  tw: { background: SURFACE, border: `1px solid ${BORDER}`, borderRadius: 10, overflow: "hidden", maxHeight: 340, overflowY: "auto" },
  th: { background: "#0D1017", color: "#5A6480", padding: "10px 14px", textAlign: "left", letterSpacing: "0.1em", textTransform: "uppercase", fontSize: 10, borderBottom: `1px solid ${BORDER}` },
  td: { padding: "9px 14px", borderBottom: `1px solid ${BORDER}22`, color: "#A8B3C8", verticalAlign: "middle" },
  pipe: { background: SURFACE, border: `1px solid ${BORDER}`, borderRadius: 10, padding: "24px 28px", marginTop: 20 },
  lbl: { fontSize: 10, color: "#5A6480", letterSpacing: "0.15em", textTransform: "uppercase", marginBottom: 16 },
  sd: (d) => ({ display: "flex", alignItems: "flex-start", gap: 14, opacity: d ? 1 : 0.35, marginBottom: 12 }),
  dot: (d) => ({ width: 22, height: 22, borderRadius: "50%", border: `2px solid ${d ? ACCENT : BORDER}`, background: d ? ACCENT+"22" : "transparent", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10, color: d ? ACCENT : "#444", flexShrink: 0, marginTop: 1 }),
};

export default function App() {
  const [file, setFile] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const fileRef = useRef();

  const handleFile = useCallback((f) => {
    if (!f) return;
    if (!f.name.endsWith(".csv")) { setError("Please upload a .csv file"); return; }
    setFile(f); setError(null); setResult(null);
  }, []);

  const onDrop = useCallback((e) => { e.preventDefault(); setDragging(false); handleFile(e.dataTransfer.files[0]); }, [handleFile]);

  const run = useCallback(() => {
    if (!file) return; setProcessing(true); setError(null);
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const rows = parseZoomCSV(e.target.result);
        const { cleaned, stats } = process(rows);
        setResult({ cleaned, stats, csv: toCSV(cleaned) });
      } catch (err) { setError("Processing failed: " + err.message); }
      setProcessing(false);
    };
    reader.readAsText(file);
  }, [file]);

  const download = useCallback(() => {
    if (!result) return;
    const blob = new Blob([result.csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob); const a = document.createElement("a");
    a.href = url; a.download = "cleaned_attendees.csv"; a.click(); URL.revokeObjectURL(url);
  }, [result]);

  const reset = () => { setFile(null); setResult(null); setError(null); };

  const STEPS = [
    ["Parse Attendee Details section", "Skips host/panelist/metadata and finds attendee rows", !!file],
    ["Remove 'No' attended rows", "Filters out registrants who never joined", !!result],
    ["Sum time for re-joiners", "Merges duplicate emails, adds all session minutes", !!result],
    ["Clean phone numbers", "Strips +, spaces, commas, dashes — digits only", !!result],
    ["Deduplicate by email", "One row per attendee with total time", !!result],
    ["RIGHT(phone, 10)", "Keeps only last 10 digits — removes country codes", !!result],
    ["Export 4-column CSV", "Attended · Phone · Email · Time in Session (min)", !!result],
  ];

  return (
    <div style={s.app}>
      <div style={s.hdr}>
        <div style={s.logo}>⚡</div>
        <div>
          <div style={{ fontSize: 14, color: "#FFF", letterSpacing: "0.08em", fontWeight: 600 }}>ZOOM ATTENDEE PROCESSOR</div>
          <div style={{ fontSize: 10, color: "#5A6480", letterSpacing: "0.12em", textTransform: "uppercase", marginTop: 2 }}>Automation Pipeline · Be10x Webinar Tools</div>
        </div>
        <div style={{ marginLeft: "auto" }}><span style={s.badge(ACCENT)}>v1.1</span></div>
      </div>

      <div style={s.main}>
        <div style={{ display: "grid", gridTemplateColumns: result ? "280px 1fr" : "320px 1fr", gap: 28 }}>
          {/* LEFT */}
          <div>
            {!result && (
              <>
                <div style={s.dz(dragging)}
                  onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
                  onDragLeave={() => setDragging(false)} onDrop={onDrop}
                  onClick={() => fileRef.current.click()}>
                  <input ref={fileRef} type="file" accept=".csv" style={{ display: "none" }} onChange={(e) => handleFile(e.target.files[0])} />
                  <div style={{ fontSize: 32, marginBottom: 12 }}>📂</div>
                  <div style={{ fontSize: 13, color: "#8892A4", lineHeight: 1.7 }}>
                    {file
                      ? <><span style={{ color: ACCENT }}>✓ {file.name}</span><br /><span style={{ fontSize: 11 }}>{(file.size/1024).toFixed(1)} KB ready</span></>
                      : <><span style={{ color: ACCENT, textDecoration: "underline" }}>Click to upload</span> or drag & drop<br /><span style={{ fontSize: 11 }}>Zoom Attendee Report (.csv)</span></>}
                  </div>
                </div>
                {file && (
                  <div style={{ marginTop: 16, textAlign: "center" }}>
                    <button style={s.btn} onClick={run} disabled={processing}>
                      {processing ? "⏳  Processing..." : "▶  Run Pipeline"}
                    </button>
                  </div>
                )}
              </>
            )}

            {result && (
              <div style={{ background: SURFACE, border: `1px solid ${BORDER}`, borderLeft: `3px solid ${ACCENT}`, borderRadius: 8, padding: "20px 18px" }}>
                <div style={s.lbl}>Source File</div>
                <div style={{ fontSize: 11, color: "#8892A4", wordBreak: "break-all", marginBottom: 16 }}>{file?.name}</div>
                <div style={s.lbl}>Output</div>
                <div style={{ fontSize: 11, color: ACCENT, marginBottom: 20 }}>cleaned_attendees.csv</div>
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  <button style={s.btn} onClick={download}>⬇  Download CSV</button>
                  <button style={s.btnO} onClick={reset}>↩  Process New File</button>
                </div>
              </div>
            )}

            {error && <div style={{ marginTop: 12, padding: "12px 14px", background: "#FF4D4D11", border: "1px solid #FF4D4D44", borderRadius: 6, color: "#FF7A7A", fontSize: 11 }}>⚠ {error}</div>}

            <div style={s.pipe}>
              <div style={s.lbl}>Processing Steps</div>
              {STEPS.map(([label, desc, done], i) => (
                <div key={i} style={s.sd(done)}>
                  <div style={s.dot(done)}>{done ? "✓" : i + 1}</div>
                  <div>
                    <div style={{ fontSize: 11, color: i === 5 ? ACCENT : "#C8D0E0", fontWeight: 600, marginBottom: 2 }}>{label}</div>
                    <div style={{ fontSize: 10, color: "#5A6480", lineHeight: 1.5 }}>{desc}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* RIGHT */}
          <div>
            {!result && (
              <div style={{ background: SURFACE, border: `1px solid ${BORDER}`, borderRadius: 10, padding: "32px 28px" }}>
                <div style={s.lbl}>What this does</div>
                {[
                  ["🔢", "Phone Cleanup", "Removes +, spaces, commas, dots, semicolons — pure digits only"],
                  ["✂️", "RIGHT(phone, 10)", "Applies Excel's RIGHT() logic — keeps last 10 digits, drops country codes like 91"],
                  ["⏱", "Session Merge", "Re-joiners detected by email; all session times summed into one row"],
                  ["🔁", "Deduplication", "One row per email — no duplicate attendees in output"],
                  ["✅", "Attendance Filter", "Rows with Attended = No removed entirely"],
                  ["📋", "4-Column Output", "Final CSV: Attended · Phone Number · Email · Time in Session (Minutes)"],
                ].map(([icon, title, desc]) => (
                  <div key={title} style={{ display: "flex", gap: 14, marginBottom: 22 }}>
                    <div style={{ fontSize: 20, flexShrink: 0, marginTop: 2 }}>{icon}</div>
                    <div>
                      <div style={{ fontSize: 12, color: title === "RIGHT(phone, 10)" ? ACCENT : "#C8D0E0", fontWeight: 600, marginBottom: 3 }}>{title}</div>
                      <div style={{ fontSize: 11, color: "#5A6480", lineHeight: 1.6 }}>{desc}</div>
                    </div>
                  </div>
                ))}

                {/* RIGHT() formula explainer */}
                <div style={{ marginTop: 8, background: "#0D1017", border: `1px solid ${ACCENT}22`, borderRadius: 8, padding: "16px 18px" }}>
                  <div style={{ fontSize: 10, color: ACCENT, letterSpacing: "0.1em", textTransform: "uppercase", marginBottom: 10 }}>Formula Logic</div>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                    {[
                      ["+919876543210", "Raw input"],
                      ["→", null],
                      ["919876543210", "Digits only"],
                      ["→", null],
                      ["9876543210", "RIGHT(10)"],
                    ].map(([val, lbl], i) => lbl === null
                      ? <span key={i} style={{ color: "#444", fontSize: 14 }}>{val}</span>
                      : (
                        <div key={i} style={{ textAlign: "center" }}>
                          <div style={{ fontSize: 12, color: lbl === "RIGHT(10)" ? ACCENT : "#8892A4", fontWeight: lbl === "RIGHT(10)" ? 700 : 400, fontFamily: "monospace" }}>{val}</div>
                          <div style={{ fontSize: 9, color: "#444", marginTop: 3, letterSpacing: "0.08em" }}>{lbl}</div>
                        </div>
                      )
                    )}
                  </div>
                </div>
              </div>
            )}

            {result && (
              <>
                <div style={s.sg}>
                  {[
                    [result.stats.totalRaw, "Raw Rows Parsed", "#8892A4"],
                    [result.stats.noRemoved, "No-Shows Removed", "#FF6B6B"],
                    [result.stats.duplicatesRemoved, "Rejoins Merged", "#FFB347"],
                    [result.stats.finalCount, "Final Attendees", ACCENT],
                  ].map(([val, label, color]) => (
                    <div key={label} style={s.sc(color)}>
                      <div style={s.sv(color)}>{val.toLocaleString()}</div>
                      <div style={s.sl}>{label}</div>
                    </div>
                  ))}
                </div>

                <div style={{ fontSize: 10, color: "#5A6480", letterSpacing: "0.1em", textTransform: "uppercase", marginBottom: 6 }}>Preview · First 50 rows of {result.cleaned.length.toLocaleString()} total</div>
                <div style={s.tw}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11 }}>
                    <thead>
                      <tr>{["Attended","Phone Number","Email","Time (min)"].map(h => <th key={h} style={s.th}>{h}</th>)}</tr>
                    </thead>
                    <tbody>
                      {result.cleaned.slice(0, 50).map((r, i) => (
                        <tr key={i} style={{ background: i % 2 === 0 ? "transparent" : "#0D1017" }}>
                          <td style={s.td}><span style={s.badge(ACCENT)}>{r.attended}</span></td>
                          <td style={s.td}>
                            {r.phone
                              ? <span style={{ color: r.phone.length === 10 ? ACCENT : "#FFB347" }}>{r.phone}</span>
                              : <span style={{ color: "#333" }}>—</span>}
                          </td>
                          <td style={s.td}>{r.email}</td>
                          <td style={{ ...s.td, color: r.time > 120 ? ACCENT : "#A8B3C8", fontWeight: r.time > 120 ? 700 : 400 }}>{r.time}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8 }}>
                  {result.cleaned.length > 50 && <div style={{ fontSize: 10, color: "#5A6480" }}>+ {result.cleaned.length - 50} more rows in downloaded file</div>}
                  <div style={{ fontSize: 10, color: "#5A6480", marginLeft: "auto" }}>
                    <span style={{ color: ACCENT }}>■</span> 10-digit &nbsp;
                    <span style={{ color: "#FFB347" }}>■</span> &lt;10 digits (short number)
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}