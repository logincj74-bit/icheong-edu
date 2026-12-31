const base=require('./fixture-sdk.cjs');
const program={
 id:'test-program',university_id:'test-university',university:'가상대학교',admission_year:2028,
 unit:'가상학과',round:'susi',program_type:'school_record',program_name:'검사용 전형',
 quota:0,method:null,csat_minimum:null,essay_date:'2027-11-19',interview_date:null,doc_stage:'guideline',
 verified_on:'2026-12-13',source_id:'test-source',state:'draft',version:2,
 source:{source_url:'javascript:alert(1)',announced_on:'2026-12-13',verified_at:'2026-12-13'},
 changes:[{field:'수능최저',before_value:'가상 변경 전',after_value:'가상 변경 후',source:{source_url:'https://example.invalid/source'}}]
};
module.exports=base.replace("from(name){", `from(name){
  if(name==='edu_briefing_bookmarks'){window.fixtureBookmarks??=new Set();const B=window.fixtureBookmarks;
   const done=v=>({then:(f,r)=>Promise.resolve(v).then(f,r)});
   return {select:()=>done({data:[...B].map(briefing_id=>({briefing_id})),error:null}),
    insert:row=>{B.add(row.briefing_id);return done({error:null});},
    delete:()=>{const q={eq:(c,v)=>{if(c==='briefing_id')B.delete(v);return q;},then:(f,r)=>Promise.resolve({error:null}).then(f,r)};return q;}};
  }
  if(name==='edu_admission_sources')return {select:column=>{
   if(column!=='supersede_relation')throw Error('unexpected probe query');
   return {limit:()=>({error:window.admissionsLegacy?{code:'42703'}:null})};
  }};
`).replace("async rpc(name, args = {}) {",`async rpc(name, args = {}) {
  window.releaseCalls??=[];
  if(name.startsWith('edu_public_')||name.startsWith('edu_admin_save_')||name==='edu_admin_list_mbti')window.releaseCalls.push({name,args});
  if(name==='edu_push_config')return {data:{enabled:false,public_key:null},error:null};
  if(name==='edu_public_list_universities'&&window.bigUniversity){const all=[{id:'big',name:'가상가톨릭대학교',region:'경기'},{id:'small',name:'대구가상가톨릭대학교',region:'경북'},{id:'yon',name:'연세대학교',region:'서울'}];return {data:{records:all.filter(u=>u.name.includes(args.p_query||'')),has_more:false}};}
  if(name==='edu_public_list_universities')return {data:{records:[{id:'test-university',name:'가상대학교',region:'전북',homepage_url:null,admission_url:null}],has_more:false}};
  const program=${JSON.stringify(program)};
  if(name==='edu_public_unit_totals')return window.bigUniversity?{data:{records:args.p_university_id==='big'?[{campus:null,unit:'의예과',susi:80,jeongsi:20,extra:3,unmarked:0,open:0,susi_programs:18,jeongsi_programs:2}]:[]}}:{error:{code:'PGRST202'}};
  if(name==='edu_public_find_schools'){window.lastSchoolFilter=args?.p_filter;if(!window.bigUniversity)return {error:{code:'PGRST202'}};
   const f=args.p_filter,rows=[{university_id:'big',university:'가상가톨릭대학교',region:'경기',campus:null,programs:20,units:['의예과']},{university_id:'yon',university:'연세대학교',region:'서울',campus:'서울',programs:4,units:['의예과']},{university_id:'yon',university:'연세대학교',region:'서울',campus:'미래',programs:3,units:['의예과']}];
   return {data:{records:f.track==='medical_md'?rows:f.query==='가상05학'?rows.slice(0,1).map(x=>({...x,programs:10,units:['가상05학과']})):[]}};}
  if(name==='edu_public_list_programs'){
   window.lastProgramFilter=args?.p_filter;
   if(window.bigUniversity&&args.p_filter.university_id==='yon'){const row=(campus,i)=>({...program,id:campus+i,university_id:'yon',university:'연세대학교',unit:'의예과',campus,program_name:campus+i});return {data:{records:[row('서울',1),row('서울',2),row('미래',1)],has_more:false}};}
   if(window.bigUniversity){const f=args.p_filter,all=Array.from({length:620},(_,i)=>({...program,id:'b'+i,university_id:'big',university:'가상가톨릭대학교',unit:i<600?'가상'+String(Math.floor(i/10)).padStart(2,'0')+'학과':'의예과',program_name:(i%10===3&&i<600?'지역균형':'')+'전형'+i,...(i<600?{}:{quota:26,review_status:'verified',method:'[1단계(5배수)] 서류 100%; [2단계] 1단계 70%+면접 30%',csat_minimum:'국어, 수학, 영어, 탐구 중 3개 영역 등급 합 5 이내; 한국사 응시 필수'})}))
     .filter(x=>(!f.query||(x.university+' '+x.unit+' '+x.program_name).includes(f.query))&&(!f.track||x.unit==='의예과'));const from=args.p_offset||0,to=from+(args.p_limit||20);
    return {data:{records:all.slice(from,to),has_more:all.length>to}};}
   const row=window.admissionsLegacy?program:{
    ...program,review_status:'unconfirmed',source_page:'14,31',doc_version:'가상 v2',correction_notice:true,
    source_excerpt:'공개 금지 가상 원문',source:{...program.source,supersede_relation:'unconfirmed'},...window.fixtureRow
   };
   return {data:{records:[row],has_more:false}};
  }
  if(name==='edu_admin_list_admissions'){
   const source={id:'test-source',university:'가상대학교',admission_year:2028,title:'가상 출처',source_url:'https://example.invalid/source',publisher:'university',doc_kind:'guideline',version:1};
   const records={
    university:[{id:'test-university',name:'가상대학교'}],
    source:[source,{...source,id:'old-source',title:'이전 출처'}],
    program:window.admissionsLegacy?[program]:[
     {...program,review_status:'verified',source_page:'12-13',source_excerpt:'원장 전용 근거',doc_version:'가상 v1'},
     {...program,id:'hold-1',unit:'불일치 학과',review_status:'source_conflict'},
     {...program,id:'hold-2',unit:'확인 필요 학과',review_status:'needs_university'},
     {...program,id:'unknown',unit:'미확인 학과',review_status:'unconfirmed'}
    ]
   };
   if(args.p_filter?.state==='trashed')return {data:{records:(records[args.p_kind]||[]).slice(0,1).map(r=>({...r,id:'trashed-1',unit:'휴지통 학과',state:'trashed'})),has_more:false}};
   return {data:{records:records[args.p_kind],has_more:false}};
  }
  if(name==='edu_admin_save_admission'){
   const p=args.p_values;
   if(window.admissionsLegacy&&Object.hasOwn(p,'review_status'))throw Error('legacy received unsupported keys');
   const review_reset=args.p_kind==='program'&&p.quota!==0&&!p.review_confirmed&&!window.admissionsLegacy;
   return {data:{status:'ok',record:{review_reset}}};
  }
  if(name==='edu_admin_purge_program'||name==='edu_admin_empty_program_trash'){window.releaseCalls.push({name,args});return {data:{status:'ok',deleted:1,kept:0}};}
  if(name==='edu_admin_admission_action'){
   window.releaseCalls.push({name,args});
   return args.p_id==='unknown'?{error:{message:'review_hold',code:'22023'}}:{data:{status:'ok'}};
  }
  if(name==='edu_admin_import_results'){
   window.releaseCalls.push({name,args});
   const conflict=args.p_rows.filter(r=>r.unit==='충돌학과').length;
   return {data:{status:args.p_dry_run?'dry_run':'ok',counts:{created:args.p_rows.length-conflict,unchanged:0,conflict},errors:[],conflicts:conflict?[{row:1,key:'가상대학교 / 충돌학과'}]:[]}};
  }
  if(name==='edu_admin_import_admissions'){
   window.releaseCalls.push({name,args});
   return {data:{status:'invalid',errors:[{section:'sources',row:1,message:'source_file_changed',
    detail:{stored_sha256:'a'.repeat(64),input_sha256:'b'.repeat(64)}}],
    conflicts:[{section:'programs',row:1,fields:['review_status','source_excerpt','file_sha256']}]}};
  }
  if(name==='edu_public_search_briefings'){const all=[
   {id:'brief-2',week_start:'2026-12-21',title:'가상 브리핑 제2호 | 정시 학생부와 수능최저',body:'보고 기준일 2026.12.21\\n\\n[이번 주 핵심]\\n가상대학교 정시에 학생부가 반영됩니다.\\n- 수능최저 완화\\n\\n[대학별 주요 변경사항]\\n<b>강조</b> 지역인재 확대',source_links:[{url:'https://example.invalid/b2.pdf',title:'가상 원문'},{url:'javascript:alert(1)',title:'나쁜 링크'}],admission_year:2028,universities:['가상대학교']},
   {id:'brief-1',week_start:'2026-12-14',title:'가상 브리핑 제1호 | 수시 확대',body:'[이번 주 핵심]\\n수시 모집인원이 늘었습니다.',source_links:[],admission_year:2028,universities:[]}];
   return {data:{records:all.slice(args.p_offset,args.p_offset+args.p_limit),has_more:all.length>args.p_offset+args.p_limit}};}
  if(name==='edu_public_list_university_changes')return {data:{records:[{id:'uc1',university:'가상대학교',category:'정시',field:'수능 성적 활용지표',scope:null,before_value:'표준점수',after_value:'<b>백분위</b>',source_page:'3',announced_on:'2026-04-30',note:null,source:{source_url:'javascript:alert(1)'}}]}};
  if(name==='edu_public_list_mbti')return window.contentMissing?{error:{code:'PGRST202'}}:{data:{records:[{id:'test-mbti',kind:args.p_kind,slug:args.p_kind==='type'?'INTJ':'intro',title:'가상 콘텐츠 · 자동 검사 전용',audience:'public',sort_order:1,updated_at:'2026-12-13'}],has_more:false}};
  if(name==='edu_public_get_mbti')return {data:{record:{id:'test-mbti',title:'가상 콘텐츠 · 자동 검사 전용',kind:args.p_kind,slug:args.p_slug,content:{format:'text',body:'<script>window.injected=true</script>\\n둘째 문단',subjects:{국어:'가상 과목 전략'},coaching:[{title:'공부 계획',body:'### 가상 로드맵\\n\\n| 시기 | 할 일 |\\n| --- | --- |\\n| 가상 고1 | 가상 과목,<br>복습 |\\n\\n가상 설명'}]},updated_at:'2026-12-13'}}};
  if(name==='edu_member_list_results'){window.releaseCalls.push({name,args});return {error:{code:'42501',message:'result_access_required',hint:'유료 상담 회원에게 상담 기간에만 공개됩니다.'}};}
  if(name==='edu_result_access_state')return {data:{signed_in:true,status:window.accessStatus||'none',open:false,windows:[{label:'수시',starts_on:'2027-09-01',ends_on:'2027-09-20'},{label:'정시',starts_on:null,ends_on:null}]}};
  if(name==='edu_request_result_access'){window.releaseCalls.push({name,args});window.accessStatus='requested';return {data:{signed_in:true,status:'requested',open:false,windows:[]}};}
  if(name==='edu_admin_list_result_access')return adminMode==='owner'?{data:{members:[{user_id:'u1',status:window.accessAlumni?'alumni':window.accessPass?'approved':'requested',pass:window.accessPass||null,name:'가상 학생',email:'s@test.invalid',requested_at:'2026-12-21T00:00:00Z'}],windows:[{id:1,label:'수시',starts_on:null,ends_on:null},{id:2,label:'정시',starts_on:null,ends_on:null}]}}:{error:{code:'42501'}};
  if(name==='edu_admin_set_result_access'){window.releaseCalls.push({name,args});window.accessPass=args.p_pass;return this.rpc('edu_admin_list_result_access');}
  if(name==='edu_admin_list_results'){window.releaseCalls.push({name,args});return adminMode==='owner'?{data:[{result_year:2026,round:'jeongsi',csat_group:'na',unit:'가상학과',program_name:'일반학생',quota:28,carryover:1,final_quota:29,competition_rate:3.76,final_cut_50:373.76,final_cut_70:373.02,extra_admits:17,score_basis:'최종등록자 수능 환산점수',source_url:'https://example.ac.kr/r.xlsx',source_title:'가상 입시결과'},{result_year:2026,round:'susi',unit:'가상학과',program_name:'일반학생',quota:19,competition_rate:18.74,final_cut_50:1.23,final_cut_70:1.26,extra_admits:12,score_basis:'최종등록자 학생부 등급'}]}:{error:{code:'42501'}};}
  if(name==='edu_admin_list_mbti')return adminMode==='owner'?{data:{records:[{id:'admin-mbti',kind:'type',slug:'INTJ',title:'검사용 관리자 콘텐츠',content:{title:'가상 학습법',overview:[{title:'개요',body:'가상 개요'}],coaching:[{title:'집중',body:'가상 집중 설명'}],subjects:{국어:'가상 국어 학습'}},audience:'members',sort_order:1,state:'draft',version:1}],has_more:false}}:{error:{code:'42501'}};
  if(name==='edu_admin_save_mbti')return adminMode!=='owner'?{error:{code:'42501'}}:window.releaseConflict?{error:{code:'40001',message:'version_conflict'}}:{data:{status:'ok'}};
`);
