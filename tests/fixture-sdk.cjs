// Synthetic test accounts only. Never connected to production.
module.exports = `
export function createClient(url,key,options){
  if(options?.auth?.storageKey==='icheong-edu:deletion'){
    let confirmed=false;
    return {
      auth:{
        async signInWithPassword({email,password}){
          window.deletionChecks.push(['reauthenticate',email,options.auth.persistSession]);
          if(password!=='synthetic-test-password')return {error:{code:'invalid_credentials'}};
          confirmed=true;
          return {data:{user:{id:'a',email},session:{access_token:'synthetic'}}};
        }
      },
      async rpc(name,{p_confirm}){
        window.deletionChecks.push(['rpc',name,p_confirm,confirmed]);
        if(window.deletionResponse==='residual')return {error:{code:'P0001'}};
        if(window.deletionResponse==='unavailable')return {error:{code:'PGRST202'}};
        return {data:{status:window.deletionResponse==='already'?'already_deleted':'deleted'}};
      }
    };
  }
  window.deletionChecks=[];
  const noticeMode = new URLSearchParams(location.search).get('notices');
  const adminMode = new URLSearchParams(location.search).get('admin') || (noticeMode==='owner'?'owner':null);
  window.adminFixture = {key:{id:'admin-fixture'},label:'가상 시험',summary:'가상 사용자 시험',
    deleted_at:null,values:{exam_date:'2026-12-12',provider:'검증 기관',title:'가상 시험',admission_year:2028,round_no:1}};
  const recordMode = new URLSearchParams(location.search).get('record');
  if(recordMode){
    const values = recordMode==='goal' ? {curriculum:'integrated',subject:'영어',metric:'grade',provider:'검증 기관',target:2} :
      {curriculum:recordMode==='selective'?'selective':'integrated',subject:recordMode==='foreign'?'제2외국어·한문':recordMode==='selective'?'국어':'영어',raw_score:0,standard_score:null,percentile:null,grade:2,elective:recordMode==='foreign'?'일본어Ⅰ':null};
    window.adminFixture={key:recordMode==='goal'?{id:'goal-fixture'}:{exam_id:'score-fixture',subject:values.subject},label:'관리자 체제 검증',summary:'가상 검증',deleted_at:null,values};
  }
  window.adminCalls = [];
  const vocationalFixture=new URLSearchParams(location.search).get('voc');
  const curriculumFixture=new URLSearchParams(location.search).has('curriculum');
  const goalFixture=new URLSearchParams(location.search).has('goals');
  let user=(goalFixture || adminMode || curriculumFixture || vocationalFixture || (noticeMode && noticeMode!=='guest')) ? {id:'a',email:'pilot@example.invalid'} : null, callback;
  const legacy=new URLSearchParams(location.search).has('legacy');
  const tables={edu_briefings:[],edu_exams:[],edu_scores:[],edu_profiles:[]};
  if(goalFixture){
    tables.edu_exams.push({id:'fixture',user_id:'a',provider:'검증 기관',title:'목표 검증 시험',admission_year:2028,exam_date:'2026-12-12',round_no:1});
    tables.edu_scores.push({exam_id:'fixture',user_id:'a',subject:'국어',percentile:88});
  }
  if(curriculumFixture){
    for(const [curriculum,mark] of [['integrated',70],['selective',90]]){
      for(let i=0;i<3;i++){
        const id=curriculum+i;
        tables.edu_exams.push({id,user_id:'a',curriculum,provider:'체제 검증',title:id,admission_year:2028,exam_date:'2026-12-'+(20-i),round_no:1});
        tables.edu_scores.push({exam_id:id,user_id:'a',subject:'국어',percentile:mark+i});
      }
    }
  }
  if(vocationalFixture){
    tables.edu_exams.push({id:'voc-fixture',user_id:'a',curriculum:'integrated',provider:'가상기관',title:'탐구 규칙 가상시험',admission_year:2028,exam_date:'2026-12-13',round_no:1});
    const subjects=vocationalFixture==='empty'?[]:vocationalFixture==='both'?['성공적인 직업생활','통합사회']:vocationalFixture==='job'?['성공적인 직업생활']:['통합사회'];
    for(const subject of subjects)tables.edu_scores.push({exam_id:'voc-fixture',user_id:'a',subject,raw_score:0,grade:2});
  }
  const readGoals=()=>JSON.parse(localStorage.getItem('mock-goals') || '[]');
  const writeGoals=rows=>localStorage.setItem('mock-goals',JSON.stringify(rows));
  const noticeKey='mock-notices';
  const readNotices=()=>JSON.parse(localStorage.getItem(noticeKey)||'null')||[
    ...[1,2,3,4].map(n=>({id:'public-'+n,title:'공개 공지 '+n,body:'공개 본문 '+n,state:'published',is_pinned:n===1,version:1,created_at:'2026-12-01T00:00:00Z',updated_at:'2026-12-01T00:00:00Z',published_at:'2026-12-01T00:00:00Z'})),
    {id:'draft-fixture',title:'비공개 초안',body:'초안 비밀 내용',state:'draft',is_pinned:false,version:1,updated_at:'2026-12-01T00:00:00Z'},
    {id:'trash-fixture',title:'휴지통 비공개',body:'휴지통 비밀 내용',state:'trashed',is_pinned:false,version:1,updated_at:'2026-12-01T00:00:00Z'}
  ];
  const noticeCalls=[];window.noticeCalls=noticeCalls;
  function noticeRpc(name,args){
    if(!noticeMode)return {error:{code:'PGRST202'}};
    const rows=readNotices();
    if(name==='edu_public_list_notices'){
      const published=rows.filter(row=>row.state==='published').sort((a,b)=>Number(b.is_pinned)-Number(a.is_pinned)||b.id.localeCompare(a.id));
      return {data:{records:published.slice(args.p_offset,args.p_offset+args.p_limit).map(({id,title,body,is_pinned,published_at,updated_at})=>({id,title,body,is_pinned,published_at,updated_at})),has_more:published.length>args.p_offset+args.p_limit}};
    }
    if(!user||noticeMode!=='owner')return {error:{code:'42501'}};
    if(name==='edu_admin_list_notices'){
      const selected=rows.filter(row=>row.state===args.p_state);
      return {data:{records:selected.slice(args.p_offset,args.p_offset+args.p_limit),has_more:selected.length>args.p_offset+args.p_limit}};
    }
    noticeCalls.push({rpc:name,...args});
    if(window.noticeTrashed)return {error:{code:'22023',message:'notice_trashed'}};
    if(window.noticeConflict)return {error:{code:'40001'}};
    if(name==='edu_admin_empty_notice_trash'){const keep=rows.filter(r=>r.state!=='trashed');localStorage.setItem(noticeKey,JSON.stringify(keep));return {data:{status:'ok',deleted:rows.length-keep.length}};}
    if(name==='edu_admin_delete_notice'){const r=rows.find(x=>x.id===args.p_id);if(!r)return {error:{code:'P0002'}};if(r.version!==args.p_expected_version)return {error:{code:'40001'}};if(r.state!=='trashed')return {error:{code:'22023'}};localStorage.setItem(noticeKey,JSON.stringify(rows.filter(x=>x!==r)));return {data:{status:'ok',deleted:1}};}
    let row=rows.find(row=>row.id===args.p_id);
    if(args.p_id&&!row)return {error:{code:'P0002'}};
    if(row&&row.version!==args.p_expected_version)return {error:{code:'40001'}};
    if(name==='edu_admin_save_notice'){
      if(!row){row={id:'created-'+rows.length,version:0};rows.unshift(row);}
      Object.assign(row,{title:args.p_title,body:args.p_body,is_pinned:args.p_is_pinned,state:'draft',published_at:null});
    }else{
      row.state={publish:'published',unpublish:'draft',trash:'trashed',restore:'draft'}[args.p_action];
      row.published_at=row.state==='published'?'2026-12-13T01:00:00Z':null;
    }
    row.version++;row.updated_at='2026-12-13T01:00:00Z';
    localStorage.setItem(noticeKey,JSON.stringify(rows));
    return {data:{status:'ok',record:row}};
  }
  return {

    async rpc(name, args = {}) {
      if(['edu_public_list_notices','edu_admin_list_notices','edu_admin_save_notice','edu_admin_notice_action','edu_admin_delete_notice','edu_admin_empty_notice_trash'].includes(name))return noticeRpc(name,args);
      const mode = new URLSearchParams(location.search).get('admin') || (noticeMode==='owner'?'owner':null);
      if (name === 'edu_admin_context') {
        if (mode === 'missing') return {error:{code:'PGRST202'}};
        return {data:{is_admin:mode === 'owner'}};
      }
      if (name === 'icheong_central_session') return {data: mode === 'owner'
        ? {user_id:'a',one_id_admin:true,edu_admin:true,home_admin:true,display_name:'이청재 원장'}
        : {user_id:'a',one_id_admin:false,edu_admin:false,home_admin:false,display_name:null}};
      if (mode !== 'owner') return {error:{code:'42501'}};
      const record = window.adminFixture;
      if (name === 'edu_admin_list_records') {
        if (window.rejectAdminList) return {error:{code:'42501'}};
        return {data:{records:record && !!record.deleted_at === args.p_deleted ? [record] : [],has_more:false}};
      }
      window.adminCalls.push({rpc:name,...args});
      if (name === 'edu_admin_record_action' && 'p_patch' in args) throw new Error('unexpected p_patch');
      if (window.rejectAdminCode) return {error:{code:window.rejectAdminCode,message:window.rejectAdminMessage}};
      if (window.rejectAdminAction) return {error:{code:'23505'}};
      if (name === 'edu_admin_update_record') {
        Object.assign(record.values,args.p_values);
        record.label = record.values.title ?? record.label;
      }
      if (args.p_action === 'trash') record.deleted_at = '2026-12-12T00:00:00Z';
      if (args.p_action === 'restore') record.deleted_at = null;
      if (args.p_action === 'purge') window.adminFixture = null;
      return {data:{status:'ok'}};
    },
    auth:{
      onAuthStateChange(fn){callback=fn},
      async getUser(){return {data:{user}}},
      async getSession(){return {data:{session:user?{user,access_token:'synthetic'}:null}}},
      async signUp(args){window.signupRequested=true;window.signupArgs=args;return {data:{user:{id:'pending',identities:window.signupExisting?[]:[{id:'x'}]}}}},
      async resetPasswordForEmail(email){window.resetEmail=email;return {}},
      async signInWithPassword(){user={id:'a',email:'pilot@example.invalid'};return {}},
      async signOut(options){
        window.deletionChecks.push(['signOut',options?.scope??null]);
        user=null;callback('SIGNED_OUT',null);return {};
      }
    },
    from(name){
      if(name==='edu_score_goals'){
        const matches=(row,fields)=>Object.entries(fields).every(([key,value])=>row[key]===value);
        return {
          select(){return this},
          eq(key,value){return Promise.resolve({data:readGoals().filter(row=>row[key]===value)})},
          async upsert(row,options){
            if(options.onConflict!=='user_id,curriculum,subject,metric,provider')throw new Error('old goal conflict target');
            const {user_id,curriculum,subject,metric,provider}=row;
            writeGoals([...readGoals().filter(existing=>!matches(existing,{user_id,curriculum,subject,metric,provider})),row]);
            return {};
          },
          delete(){return this},
          async match(fields){writeGoals(readGoals().filter(row=>!matches(row,fields)));return {}}
        };
      }
      if(name==='edu_target_universities'){
        const read=()=>JSON.parse(localStorage.getItem('mock-targets')||'[]');let filters={},op='read',values;
        const matches=r=>Object.entries(filters).every(([k,v])=>(r[k]??null)===v);
        const execute=()=>{let rows=read(),selected=rows.filter(matches);if(op==='insert'){const row={...values,user_id:user?.id,id:'target-'+Date.now(),updated_at:new Date().toISOString()};rows.push(row);selected=[row];}if(op==='update'){for(const row of selected)Object.assign(row,values,{updated_at:new Date().toISOString()});}if(op==='delete')rows=rows.filter(r=>!matches(r));localStorage.setItem('mock-targets',JSON.stringify(rows));return {data:selected,error:null};};
        const q={select(){return this},eq(k,v){filters[k]=v;return this},is(k,v){filters[k]=v;return this},limit(){return this},order(){return this},insert(v){op='insert';values=v;return this},update(v){op='update';values=v;return this},delete(){op='delete';return this},async maybeSingle(){const r=execute();return {data:r.data[0]||null,error:null}},then(resolve){return Promise.resolve(execute()).then(resolve)}};return q;
      }
      if(name==='edu_favorites'){
        let filters={},mode='read';const read=()=>JSON.parse(localStorage.getItem('mock-favorites')||'[]');
        const q={select(){return this},eq(k,v){filters[k]=v;return this},order(){return this},delete(){mode='delete';return this},
          async upsert(row){const rows=read();const old=rows.find(r=>r.user_id===row.user_id&&r.university===row.university&&r.admission_year===row.admission_year&&(r.program_key||'')===(row.program_key||''));if(!old)rows.push({...row,id:'fav-'+rows.length});localStorage.setItem('mock-favorites',JSON.stringify(rows));return {}},
          then(resolve){const rows=read(),matches=r=>Object.entries(filters).every(([k,v])=>r[k]===v);if(mode==='delete')localStorage.setItem('mock-favorites',JSON.stringify(rows.filter(r=>!matches(r))));return Promise.resolve({data:mode==='read'?rows.filter(matches):[]}).then(resolve)}};return q;
      }
      let rows=tables[name]||[], error, patch;
      const query={
        select(columns){
          if(legacy && name==='edu_scores' && columns.includes('elective')){
            error={code:'42703',message:'column edu_scores.elective does not exist'};
          }
          return this;
        },
        eq(key,value){rows=rows.filter(row=>row[key]===value);return this},
        order(){return this},limit(){return this},range(start,end){rows=rows.slice(start,end+1);return this},
        update(fields){patch=fields;return this},
        async maybeSingle(){
          const row=rows[0];
          if(patch && row){
            const candidate={...row,...patch};
            if(tables[name].some(other=>other.id!==row.id &&
              ['user_id','exam_date','provider','title','round_no'].every(key=>other[key]===candidate[key]))){
              return {data:null,error:{code:'23505'}};
            }
            Object.assign(row,patch);
          }
          return {data:row||null};
        },
        insert(row){const saved={...row,id:'exam-'+(tables[name].length+1)};tables[name].push(saved);rows=[saved];return this},
        async single(){return {data:rows[0],error}},
        delete(){return this},
        async match(fields){tables[name]=tables[name].filter(row=>!Object.entries(fields).every(([k,v])=>row[k]===v));return {}},
        async upsert(row){
          if(window.rejectVocational)return {error:{code:'23514',message:'vocational_inquiry_conflict',hint:'서버 확인: 직업탐구와 사회·과학탐구를 함께 저장할 수 없습니다.'}};
          if(legacy && 'elective' in row)return {error:{code:'PGRST204'}};
          tables[name]=tables[name].filter(existing=>existing.exam_id!==row.exam_id||existing.subject!==row.subject);
          tables[name].push(row);
          return {};
        },
        then(resolve){return Promise.resolve({data:rows,error}).then(resolve)}
      };
      return query;
    }
  }
}
`;
