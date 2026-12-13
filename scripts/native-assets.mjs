// Mechanical platform asset sizing only. Official logo artwork is unchanged.
import sharp from 'sharp';
import {readdir,readFile,mkdir} from 'node:fs/promises';
const logo='assets/cheongla-icon-512-v2.png';
const sizes={mdpi:48,hdpi:72,xhdpi:96,xxhdpi:144,xxxhdpi:192};
for(const [density,size]of Object.entries(sizes)){
 await mkdir(`android/app/src/main/res/mipmap-${density}`,{recursive:true});
 for(const name of ['ic_launcher','ic_launcher_round','ic_launcher_foreground'])await sharp(logo).resize(size,size,{fit:'contain',background:'#fff'}).png().toFile(`android/app/src/main/res/mipmap-${density}/${name}.png`);
}
// Centered launch assets keep the snow-white brand background across densities.
const res='android/app/src/main/res';
const sizesByPath=JSON.parse(await readFile('scripts/native-asset-sizes.json','utf8'));
for(const [file,[width,height]]of Object.entries(sizesByPath)){
 await mkdir(`${res}/${file.split('/')[0]}`,{recursive:true});
 await sharp({create:{width,height,channels:4,background:'#f3f7f7'}}).composite([{input:await sharp(logo).resize(Math.min(192,Math.floor(Math.min(width,height)*.4))).toBuffer(),gravity:'centre'}]).png().toFile(`${res}/${file}`);
}
await sharp(logo).resize(1024,1024).flatten({background:'#fff'}).png().toFile('ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png');
const splash='ios/App/App/Assets.xcassets/Splash.imageset';for(const file of await readdir(splash))if(file.endsWith('.png'))await sharp({create:{width:2732,height:2732,channels:3,background:'#f3f7f7'}}).composite([{input:await sharp(logo).resize(512,512).toBuffer(),gravity:'centre'}]).png().toFile(`${splash}/${file}`);
console.log('Official logo sized for native icons and centered launch assets. No artwork redesigned.');
