const base=require('./fixture-sdk.cjs');
module.exports=base.replace("async rpc(name, args = {}) {",`async rpc(name, args = {}) {
  window.releaseCalls??=[];
  if(name.startsWith('edu_public_')||name.startsWith('edu_admin_save_')||name==='edu_admin_list_mbti')window.releaseCalls.push({name,args});
  if(name==='edu_public_list_universities')return {data:{records:[{id:'test-university',name:'가상대학교',region:'전북',homepage_url:null,admission_url:null}],has_more:false}};
  if(name==='edu_public_list_programs')return {data:{records:[{id:'test-program',university_id:'test-university',university:'가상대학교',admission_year:2028,unit:'가상학과',round:'susi',program_type:'school_record',program_name:'검사용 전형',quota:0,method:null,csat_minimum:null,essay_date:'2027-11-19',interview_date:null,doc_stage:'guideline',verified_on:'2026-12-13',source:{source_url:'javascript:alert(1)',announced_on:'2026-12-13',verified_at:'2026-12-13'},changes:[{field:'수능최저',before_value:'가상 변경 전',after_value:'가상 변경 후',source:{source_url:'https://example.invalid/source'}}]}],has_more:false}};
  if(name==='edu_public_search_briefings')return {data:{records:[],has_more:false}};
  if(name==='edu_public_list_mbti')return window.contentMissing?{error:{code:'PGRST202'}}:{data:{records:[{id:'test-mbti',kind:args.p_kind,slug:args.p_kind==='type'?'INTJ':'intro',title:'가상 콘텐츠 · 자동 검사 전용',audience:'public',sort_order:1,updated_at:'2026-12-13'}],has_more:false}};
  if(name==='edu_public_get_mbti')return {data:{record:{id:'test-mbti',title:'가상 콘텐츠 · 자동 검사 전용',kind:args.p_kind,slug:args.p_slug,content:{format:'text',body:'<script>window.injected=true</script>\\n둘째 문단',subjects:{국어:'가상 과목 전략'},coaching:[{title:'시간관리',body:'가상 시간관리 설명'}]},updated_at:'2026-12-13'}}};
  if(name==='edu_admin_list_mbti')return adminMode==='owner'?{data:{records:[{id:'admin-mbti',kind:'type',slug:'INTJ',title:'검사용 관리자 콘텐츠',content:{title:'가상 학습법',overview:[{title:'개요',body:'가상 개요'}],coaching:[{title:'집중',body:'가상 집중 설명'}],subjects:{국어:'가상 국어 학습'}},audience:'members',sort_order:1,state:'draft',version:1}],has_more:false}}:{error:{code:'42501'}};
  if(name==='edu_admin_save_mbti')return adminMode!=='owner'?{error:{code:'42501'}}:window.releaseConflict?{error:{code:'40001',message:'version_conflict'}}:{data:{status:'ok'}};
`);
