// 출력 시험: 창에 이름을 적고 '출력'을 누른 뒤, 종이로 가는 쪽마다 들어 있는 글을 돌려준다.
// 모든 메뉴가 청라 표지로 시작하고 사이트 주소가 없어야 한다. PRINT_SHOTS에 폴더를 주면 쪽 그림을 남긴다.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
module.exports=async(page,button,{memo,shot}={})=>{
 await page.evaluate(()=>{window.printedPages=null;window.print=()=>{window.printedPages=[...document.querySelectorAll('#mbtiPrint img')].map(i=>({text:i.alt,src:i.src}));};});
 await button.click();const box=page.locator('.print-note');await box.locator('input').fill('김가상');if(memo)await box.locator('textarea').fill(memo);
 await box.getByRole('button',{name:'출력',exact:true}).click();
 await page.waitForFunction(()=>window.printedPages||/못했어요/.test(document.querySelector('.print-note [role=status]')?.textContent||''),null,{timeout:30000});
 const pages=await page.evaluate(()=>window.printedPages);assert(pages,'출력물을 만들지 못함');
 if(process.env.PRINT_SHOTS&&shot)pages.forEach((p,i)=>fs.writeFileSync(path.join(process.env.PRINT_SHOTS,`${shot}-${i+1}.jpg`),Buffer.from(p.src.split(',')[1],'base64')));
 assert(pages.length>=2);assert.match(pages[0].text,/독학재수학원 청라/);assert.match(pages[0].text,/김가상 학생/);
 const text=pages.map(p=>p.text).join('\n');assert.doesNotMatch(text,/github\.io|pilot\.invalid|undefined|NaN|\[object/);
 if(memo)assert(pages[1].text.replace(/\s/g,'').includes(memo.replace(/\s/g,'')),'상담 의견은 본문 첫 장에 있다');
 await page.evaluate(()=>dispatchEvent(new Event('afterprint')));assert.equal(await page.locator('#mbtiPrint').count(),0);assert.equal(await box.count(),0);
 return text;
};
