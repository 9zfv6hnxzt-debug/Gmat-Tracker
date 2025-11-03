import React, { useState, useEffect } from "react";
/* GMAT Tracker App.jsx - Blue-Gray theme. Single-file main component.
   This project uses Recharts and Papaparse. Data stored in LocalStorage (public app).
   To run locally:
     1. npm init -y
     2. npm install react react-dom recharts papaparse file-saver
     3. Use a bundler like Vite or CRA. For Vite, see README.
*/
import {
  LineChart, Line, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, PieChart, Pie, Cell, Legend, CartesianGrid,
} from "recharts";
import Papa from "papaparse";
import { saveAs } from "file-saver";

const DEFAULT_TOPICS = {
  Quant: [
    "Algebra","Arithmetic","Number Properties","Fractions & Decimals","Ratios & Proportions","Percentages","Equations","Inequalities","Functions","Coordinate Geometry","Geometry","Triangles","Circles","Trigonometry","Probability","Permutations & Combinations","Data Sufficiency","Work & Time","Speed & Distance","Logarithms"
  ],
  Verbal: [
    "Sentence Correction","Subject-Verb Agreement","Modifiers","Parallelism","Pronouns","Idioms","Verb Tenses","Meaning & Tone","RC Main Idea","RC Inference","RC Detail","CR Assumption","CR Strengthen","CR Weaken","Vocabulary in Context","SC Comparisons","SC Pronouns","SC Parallelism","SC Verb Forms","RC Structure"
  ],
  DI: [
    "Tables Interpretation","Line Charts","Bar Charts","Pie Charts","Combo Charts","Data Sufficiency DI","Rates & Ratios","Time Series","Cumulative Data","Two-way Tables","Data Conversion","Percentage Change","Pivot Reasoning","Caselets","Scatterplots","Histograms","Growth Rates","Index Numbers","Mean/Median/Mode","Weighted Avg"
  ]
};

function uid(){ return Math.random().toString(36).slice(2,9); }
function buildInitialRows(topicNames){ return topicNames.map((t)=>({ id: uid(), topic: t, subtopic: "", difficulty: "Medium", attempts: 0, correct: 0, lastRevised: "", notes: "" })); }
function accuracy(row){ return row.attempts ? row.correct / row.attempts : null; }
function computeProgress(row){ const acc = accuracy(row); if(acc===null) return 0; let recency=0; if(row.lastRevised){ const days = Math.floor((Date.now()-new Date(row.lastRevised))/(1000*60*60*24)); recency = Math.max(0, Math.min(1, (30-days)/30)); } return acc*0.7 + recency*0.3; }
function linearPredict(values){ const n=values.length; if(n<2) return null; const xs = values.map((_,i)=>i+1); const ys = values; const xMean = xs.reduce((a,b)=>a+b,0)/n; const yMean = ys.reduce((a,b)=>a+b,0)/n; let num=0, den=0; for(let i=0;i<n;i++){ num += (xs[i]-xMean)*(ys[i]-yMean); den += (xs[i]-xMean)*(xs[i]-xMean); } if(den===0) return ys[ys.length-1]; const m=num/den; const c=yMean - m*xMean; const nextX=n+1; return Math.round(m*nextX + c); }

export default function App(){
  const persisted = JSON.parse(localStorage.getItem("gmat_tracked_v2") || "null");
  const [data, setData] = useState(persisted || { Quant: buildInitialRows(DEFAULT_TOPICS.Quant), Verbal: buildInitialRows(DEFAULT_TOPICS.Verbal), DI: buildInitialRows(DEFAULT_TOPICS.DI), mocks: [{ id: uid(), date: "", quant: null, verbal: null }], controls: { weakCut: 0.6, daysCut: 10 } });
  const [activeSection, setActiveSection] = useState("Quant");
  useEffect(()=>{ localStorage.setItem("gmat_tracked_v2", JSON.stringify(data)); }, [data]);

  function updateRow(section, id, patch){ setData(d=>({ ...d, [section]: d[section].map(r=> r.id===id ? {...r, ...patch} : r) })); }
  function addTopic(section, topicName=""){ const row={ id: uid(), topic: topicName || "New Topic", subtopic:"", difficulty:"Medium", attempts:0, correct:0, lastRevised:"", notes:"" }; setData(d=>({ ...d, [section]: [row, ...d[section]] })); }
  function removeTopic(section, id){ setData(d=>({ ...d, [section]: d[section].filter(r=> r.id !== id) })); }
  function addMock(){ setData(d=>({ ...d, mocks: [...d.mocks, { id: uid(), date: new Date().toISOString().slice(0,10), quant: null, verbal: null }] })); }
  function updateMock(id, patch){ setData(d=>({ ...d, mocks: d.mocks.map(m=> m.id===id ? {...m, ...patch} : m) })); }
  function deleteMock(id){ setData(d=>({ ...d, mocks: d.mocks.filter(m=> m.id !== id) })); }

  function sectionStats(section){ const arr = data[section]; const total = arr.length; const attempted = arr.filter(r=> r.attempts>0).length; const accuracies = arr.map(r=> accuracy(r)).filter(v=> v!==null); const avgAcc = accuracies.length ? accuracies.reduce((a,b)=>a+b,0)/accuracies.length : 0; const strong = accuracies.filter(a=> a>0.8).length; const avg = accuracies.filter(a=> a>= data.controls.weakCut && a<=0.8).length; const weak = accuracies.filter(a=> a< data.controls.weakCut).length; return { total, attempted, avgAcc, strong, avg, weak }; }
  function topWeakTopics(count=5){ const all = [...data.Quant, ...data.Verbal, ...data.DI]; const withAcc = all.map(r=> ({ ...r, acc: accuracy(r), section: data.Quant.includes(r) ? "Quant" : data.Verbal.includes(r) ? "Verbal" : "DI" })).filter(r=> r.acc !== null).sort((a,b)=> a.acc - b.acc); return withAcc.slice(0,count); }

  const mockTotals = data.mocks.map(m=> (m.quant||m.quant===0 ? Number(m.quant) : null) && (m.verbal||m.verbal===0 ? Number(m.verbal) : null) ? (Number(m.quant||0)+Number(m.verbal||0)) : null).filter(v=> v!==null);
  const predicted = linearPredict(mockTotals);

  function exportCSV(){ const flat=[]; ["Quant","Verbal","DI"].forEach(sec=>{ data[sec].forEach(r=> flat.push({ section: sec, ...r })); }); const csv = Papa.unparse(flat); const blob = new Blob([csv], { type: "text/csv;charset=utf-8" }); saveAs(blob, "gmat_tracker_export.csv"); }
  function importCSV(file){ Papa.parse(file, { header:true, skipEmptyLines:true, complete:function(results){ const parsed=results.data; const groups={ Quant: [], Verbal: [], DI: [] }; parsed.forEach(r=>{ const sec = r.section || "Quant"; const row = { id: r.id || uid(), topic: r.topic || "", subtopic: r.subtopic || "", difficulty: r.difficulty || "Medium", attempts: Number(r.attempts || 0), correct: Number(r.correct || 0), lastRevised: r.lastRevised || "", notes: r.notes || "" }; if(!groups[sec]) groups[sec]=[]; groups[sec].push(row); }); setData(d=> ({ ...d, ...groups })); } }); }
  function downloadTemplate(){ const template=[]; ["Quant","Verbal","DI"].forEach(sec=>{ data[sec].forEach(r=> template.push({ section: sec, id: r.id, topic: r.topic, subtopic: r.subtopic, difficulty: r.difficulty, attempts: r.attempts, correct: r.correct, lastRevised: r.lastRevised, notes: r.notes })); }); const csv = Papa.unparse(template); const blob = new Blob([csv], { type: "text/csv;charset=utf-8" }); saveAs(blob, "gmat_tracker_template.csv"); }

  function SectionTable({ section }){
    const rows = data[section];
    return (
      <div style={{ background: "white", borderRadius:8, padding:16, boxShadow:"0 6px 18px rgba(47,79,111,0.08)" }}>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:12 }}>
          <h3 style={{ fontSize:16, fontWeight:700 }}>{section} Tracker</h3>
          <div style={{ display:"flex", gap:8 }}>
            <button onClick={()=> addTopic(section)} style={{ padding:"6px 10px", background:"#2F4F6F", color:"white", borderRadius:6 }}>+ Add Topic</button>
            <button onClick={()=> downloadTemplate()} style={{ padding:"6px 10px", background:"#4C6B80", color:"white", borderRadius:6 }}>Download</button>
          </div>
        </div>
        <div style={{ overflowX:"auto" }}>
          <table style={{ width:"100%", fontSize:13 }}>
            <thead style={{ color:"#6B7280", fontSize:12 }}>
              <tr><th style={{ textAlign:"left" }}>Topic</th><th>Subtopic</th><th>Difficulty</th><th>Attempts</th><th>Correct</th><th>Accuracy</th><th>Last Revised</th><th>Progress</th><th>Notes</th><th></th></tr>
            </thead>
            <tbody>
              {rows.map(r=>{ const acc = accuracy(r); const prog = computeProgress(r); let bg = "#FFFFFF"; if(acc===null) bg="#FFF"; else if(acc < data.controls.weakCut) bg="#FFF1F0"; else if(acc <= 0.8) bg="#FFFBEB"; else bg="#F0FDFA"; return (<tr key={r.id} style={{ background:bg, borderBottom:"1px solid #E6EEF3" }}><td style={{ padding:8, width:240 }}><input style={{ width:"100%", border:0, background:"transparent" }} value={r.topic} onChange={(e)=> updateRow(section, r.id, { topic: e.target.value })} /></td><td style={{ padding:8, width:180 }}><input style={{ width:"100%", border:0, background:"transparent" }} value={r.subtopic} onChange={(e)=> updateRow(section, r.id, { subtopic: e.target.value })} /></td><td style={{ padding:8 }}><select value={r.difficulty} onChange={(e)=> updateRow(section, r.id, { difficulty: e.target.value })}><option>Easy</option><option>Medium</option><option>Hard</option></select></td><td style={{ padding:8 }}><input type="number" min={0} style={{ width:60 }} value={r.attempts} onChange={(e)=> updateRow(section, r.id, { attempts: Number(e.target.value) })} /></td><td style={{ padding:8 }}><input type="number" min={0} style={{ width:60 }} value={r.correct} onChange={(e)=> updateRow(section, r.id, { correct: Number(e.target.value) })} /></td><td style={{ padding:8 }}>{acc===null ? "—" : `${Math.round(acc*100)}%`}</td><td style={{ padding:8 }}><input type="date" value={r.lastRevised||""} onChange={(e)=> updateRow(section, r.id, { lastRevised: e.target.value })} /></td><td style={{ padding:8, width:180 }}><div style={{ background:"#E6EEF3", height:10, borderRadius:6, overflow:"hidden" }}><div style={{ width:`${Math.round(prog*100)}%`, height:10, background:"linear-gradient(90deg,#2AA6C3,#2F4F6F)" }}></div></div><div style={{ fontSize:11, color:"#6B7280" }}>{Math.round(prog*100)}%</div></td><td style={{ padding:8, width:260 }}><input style={{ width:"100%", border:0, background:"transparent" }} value={r.notes} onChange={(e)=> updateRow(section, r.id, { notes: e.target.value })} /></td><td style={{ padding:8 }}><button onClick={()=> removeTopic(section, r.id)} style={{ color:"#D14343" }}>Delete</button></td></tr>) })}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  function Dashboard(){
    const qStats = sectionStats("Quant"); const vStats = sectionStats("Verbal"); const dStats = sectionStats("DI");
    const overallAcc = ((qStats.avgAcc||0)+(vStats.avgAcc||0)+(dStats.avgAcc||0))/3;
    const weakTop = topWeakTopics(5);
    const donutData = [{ name:'Weak', value:qStats.weak+vStats.weak+dStats.weak }, { name:'Average', value:qStats.avg+vStats.avg+dStats.avg }, { name:'Strong', value:qStats.strong+vStats.strong+dStats.strong }];
    const COLORS = ['#F86A6B','#FFC857','#2AA6C3'];
    return (<div style={{ display:"grid", gap:16 }}>
      <div style={{ display:"flex", gap:12 }}>
        <div style={{ flex:1, background:"white", padding:16, borderRadius:8, boxShadow:"0 6px 18px rgba(47,79,111,0.06)" }}>
          <div style={{ fontSize:12, color:"#6B7280" }}>Predicted GMAT Total</div><div style={{ fontSize:22, fontWeight:700 }}>{predicted || '—'}</div><div style={{ fontSize:11, color:"#9CA3AF" }}>(based on {mockTotals.length} mocks)</div>
        </div>
        <div style={{ flex:1, background:"white", padding:16, borderRadius:8 }}><div style={{ fontSize:12, color:"#6B7280" }}>Overall Accuracy</div><div style={{ fontSize:22, fontWeight:700 }}>{Math.round(overallAcc*100)||0}%</div><div style={{ fontSize:11, color:"#9CA3AF" }}>Avg of Quant / Verbal / DI</div></div>
        <div style={{ flex:1, background:"white", padding:16, borderRadius:8 }}><div style={{ fontSize:12, color:"#6B7280" }}>Topics Needing Attention</div><div style={{ fontSize:22, fontWeight:700 }}>{donutData[0].value}</div><div style={{ fontSize:11, color:"#9CA3AF" }}>Total weak topics across sections</div></div>
      </div>
      <div style={{ display:"flex", gap:12 }}>
        <div style={{ flex:1, background:"white", padding:16, borderRadius:8 }}>
          <h4 style={{ margin:0, marginBottom:8 }}>Mock Score Trend</h4>
          <div style={{ height:220 }}><ResponsiveContainer width="100%" height={220}><LineChart data={data.mocks.map((m,i)=> ({ name: m.date || i+1, total: (Number(m.quant||0)+Number(m.verbal||0)) })) }><CartesianGrid strokeDasharray="3 3"/><XAxis dataKey="name"/><YAxis/><Tooltip/><Line type="monotone" dataKey="total" stroke="#2F4F6F" strokeWidth={2} dot={{ r:3 }} /></LineChart></ResponsiveContainer></div>
        </div>
        <div style={{ flex:1, background:"white", padding:16, borderRadius:8 }}>
          <h4 style={{ margin:0, marginBottom:8 }}>Strength Distribution</h4>
          <div style={{ height:220, display:"flex", alignItems:"center", justifyContent:"center" }}><ResponsiveContainer width="100%" height={220}><PieChart><Pie data={donutData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={70} label>{donutData.map((entry,index)=>( <Cell key={`cell-${index}`} fill={COLORS[index%COLORS.length]} /> ))}</Pie><Legend/></PieChart></ResponsiveContainer></div>
        </div>
      </div>
      <div style={{ background:"white", padding:16, borderRadius:8 }}><h4 style={{ margin:0, marginBottom:8 }}>Top Weak Topics</h4><ol>{weakTop.map(t=>( <li key={t.id}><strong>{t.topic}</strong> <span style={{ color:"#6B7280" }}>({t.section})</span> — {Math.round(t.acc*100)}%</li> ))}</ol></div>
    </div>);
  }

  return (
    <div style={{ minHeight:"100vh", background:"#F7FAFC", padding:24, fontFamily:"Inter, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial" }}>
      <div style={{ maxWidth:1100, margin:"0 auto" }}>
        <header style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:18 }}>
          <div><h1 style={{ margin:0, fontSize:20 }}>GMAT Tracker — Blue-Gray</h1><div style={{ color:"#6B7280", fontSize:13 }}>Clean UI • Dropdowns • Filters • CSV</div></div>
          <div style={{ display:"flex", gap:8, alignItems:"center" }}>
            <input type="file" accept=".csv" onChange={(e)=> importCSV(e.target.files[0])} />
            <button onClick={exportCSV} style={{ padding:"6px 10px", background:"#2F4F6F", color:"white", borderRadius:6 }}>Export CSV</button>
            <button onClick={()=> { localStorage.removeItem('gmat_tracked_v2'); window.location.reload(); }} style={{ padding:"6px 10px", background:"#4C6B80", color:"white", borderRadius:6 }}>Reset</button>
          </div>
        </header>
        <main style={{ display:"grid", gridTemplateColumns:"320px 1fr", gap:20 }}>
          <aside style={{ display:"flex", flexDirection:"column", gap:16 }}>
            <div style={{ background:"white", padding:12, borderRadius:8 }}>
              <label style={{ fontSize:13, color:"#6B7280" }}>Section</label>
              <select value={activeSection} onChange={(e)=> setActiveSection(e.target.value)} style={{ width:"100%", marginTop:8, padding:8 }}><option>Quant</option><option>Verbal</option><option>DI</option></select>
              <div style={{ marginTop:12 }}>
                <label style={{ fontSize:13, color:"#6B7280" }}>Weak cutoff (%)</label>
                <input type="range" min={0.3} max={0.8} step={0.01} value={data.controls.weakCut} onChange={(e)=> setData(d=> ({ ...d, controls: {...d.controls, weakCut: Number(e.target.value) } }))} />
                <div style={{ fontSize:12, color:"#6B7280" }}>Current: {Math.round(data.controls.weakCut*100)}%</div>
              </div>
              <div style={{ marginTop:12 }}>
                <label style={{ fontSize:13, color:"#6B7280" }}>Days without revision</label>
                <input type="number" min={1} value={data.controls.daysCut} onChange={(e)=> setData(d=> ({ ...d, controls: {...d.controls, daysCut: Number(e.target.value) } }))} style={{ width:80, marginTop:6, padding:6 }} />
              </div>
              <div style={{ marginTop:12 }}>
                <h4 style={{ margin:0, marginBottom:8 }}>Mocks</h4>
                <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
                  {data.mocks.map(m=>( <div key={m.id} style={{ display:"flex", gap:8, alignItems:"center" }}><input type="date" value={m.date||""} onChange={(e)=> updateMock(m.id, { date: e.target.value })} style={{ padding:6 }} /><input placeholder="Quant" value={m.quant ?? ""} onChange={(e)=> updateMock(m.id, { quant: e.target.value })} style={{ width:80, padding:6 }} /><input placeholder="Verbal" value={m.verbal ?? ""} onChange={(e)=> updateMock(m.id, { verbal: e.target.value })} style={{ width:80, padding:6 }} /><button onClick={()=> deleteMock(m.id)} style={{ color:"#D14343" }}>x</button></div> ))}
                  <div style={{ display:"flex", gap:8 }}><button onClick={addMock} style={{ padding:"6px 10px", background:"#2F4F6F", color:"white", borderRadius:6 }}>+ Mock</button><button onClick={()=> { const totals = data.mocks.map(m=> (Number(m.quant||0)+Number(m.verbal||0))); alert('Predicted next total: ' + (linearPredict(totals) || '—')) }} style={{ padding:"6px 10px", background:"#4C6B80", color:"white", borderRadius:6 }}>Predict</button></div>
                </div>
              </div>
            </div>
            <div style={{ background:"white", padding:12, borderRadius:8 }}>
              <h4 style={{ margin:0, marginBottom:8 }}>Quick Actions</h4>
              <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
                <button onClick={()=> { setActiveSection('Quant'); window.scrollTo({ top: 400, behavior: 'smooth' }) }} style={{ padding:"8px 10px", background:"#2F4F6F", color:"white", borderRadius:6 }}>Go to Quant</button>
                <button onClick={()=> { setActiveSection('Verbal'); window.scrollTo({ top: 400, behavior: 'smooth' }) }} style={{ padding:"8px 10px", background:"#2F4F6F", color:"white", borderRadius:6 }}>Go to Verbal</button>
                <button onClick={()=> { setActiveSection('DI'); window.scrollTo({ top: 400, behavior: 'smooth' }) }} style={{ padding:"8px 10px", background:"#2F4F6F", color:"white", borderRadius:6 }}>Go to DI</button>
                <button onClick={exportCSV} style={{ padding:"8px 10px", background:"#2F4F6F", color:"white", borderRadius:6 }}>Export CSV</button>
                <input type="file" accept=".csv" onChange={(e)=> importCSV(e.target.files[0])} />
              </div>
            </div>
          </aside>
          <section style={{ background:"transparent" }}>
            <div style={{ background:"white", padding:16, borderRadius:8, marginBottom:12 }}><Dashboard /></div>
            <div><SectionTable section={activeSection} /></div>
          </section>
        </main>
        <footer style={{ textAlign:"center", color:"#9CA3AF", marginTop:24 }}>Built for you — public app using LocalStorage. To host: upload to GitHub & deploy on Vercel.</footer>
      </div>
    </div>
  );
}
