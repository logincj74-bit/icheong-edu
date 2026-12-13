// Shared metric/series logic for the accessible SVG and its equivalent table.
export function scoreSeries(exams,scores,{curriculum,subject,metric,provider=''}){
  return exams.filter(e=>(e.curriculum||'selective')===curriculum&&(!provider||e.provider===provider))
    .slice().sort((a,b)=>a.exam_date.localeCompare(b.exam_date)||a.id.localeCompare(b.id)).map(e=>({
      id:e.id,date:e.exam_date,title:e.title,provider:e.provider,
      value:scores.find(s=>s.exam_id===e.id&&s.subject===subject)?.[metric]??null
    }));
}
export function renderScoreChart(container,rows,metric){
  container.replaceChildren();
  const heading=document.createElement('h3');heading.textContent='장기 성적 변화';container.append(heading);
  if(!rows.length){const p=document.createElement('p');p.textContent='시험을 기록하면 같은 체제의 성적 변화가 표시됩니다.';container.append(p);return;}
  const values=rows.filter(r=>r.value!==null&&Number.isFinite(r.value));
  const note=document.createElement('p');note.textContent=values.length<2?'점수가 입력된 시험이 2회 이상이면 선으로 연결합니다.':metric==='grade'?'위로 갈수록 좋은 등급입니다.':'위로 갈수록 높은 점수입니다.';container.append(note);
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 640 240');svg.classList.add('trend-svg');svg.setAttribute('role','img');svg.setAttribute('aria-label','장기 성적 변화 그래프. 아래 표에서 시험별 수치를 확인할 수 있습니다.');
  const max=metric==='grade'?9:metric==='percentile'?100:Math.max(1,...values.map(r=>r.value));
  const x=i=>48+(rows.length===1?260:i/(rows.length-1)*540),y=value=>205-(metric==='grade'?(9-value)/8:value/max)*175;
  const axis=document.createElementNS(ns,'path');axis.setAttribute('d','M48 25V205H600');axis.setAttribute('fill','none');axis.setAttribute('stroke','#8ca69a');svg.append(axis);
  for(const value of metric==='grade'?[1,5,9]:[0,max/2,max]){const text=document.createElementNS(ns,'text');text.setAttribute('x','8');text.setAttribute('y',String(y(value)+4));text.setAttribute('fill','currentColor');text.setAttribute('font-size','13');text.textContent=Number(value.toFixed(1));svg.append(text);}
  let previous=null;
  rows.forEach((row,i)=>{if(row.value===null||!Number.isFinite(row.value)){previous=null;return;}const point=[x(i),y(row.value)];if(previous){const line=document.createElementNS(ns,'path');line.setAttribute('d',`M${previous.join(' ')}L${point.join(' ')}`);line.setAttribute('stroke','#247457');line.setAttribute('stroke-width','3');svg.append(line);}const dot=document.createElementNS(ns,'circle');dot.setAttribute('cx',point[0]);dot.setAttribute('cy',point[1]);dot.setAttribute('r','4');dot.setAttribute('fill','#247457');const title=document.createElementNS(ns,'title');title.textContent=`${row.date} · ${row.provider}: ${row.value}`;dot.append(title);svg.append(dot);previous=point;});
  container.append(svg);const wrap=document.createElement('div');wrap.className='data-table-wrap';const table=document.createElement('table');table.className='data-table';const caption=document.createElement('caption');caption.textContent='시험별 점수 (같은 체제·선택한 기관)';table.append(caption);const head=document.createElement('thead'),hr=document.createElement('tr');for(const title of ['시험일','시행기관 · 시험명','성적']){const th=document.createElement('th');th.scope='col';th.textContent=title;hr.append(th);}head.append(hr);table.append(head);const body=document.createElement('tbody');for(const row of rows){const tr=document.createElement('tr');for(const text of [row.date,`${row.provider} · ${row.title}`,row.value===null?'미입력':row.value+(metric==='grade'?'등급':'')]){const td=document.createElement('td');td.textContent=text;tr.append(td);}body.append(tr);}table.append(body);wrap.append(table);container.append(wrap);
}
