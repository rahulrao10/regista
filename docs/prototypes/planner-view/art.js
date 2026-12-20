function illustration(kind,n=0){
 const el=document.createElement('canvas'),w=kind==='avatar'?100:500,h=kind==='avatar'?100:kind==='hero'?240:214;
 let c=el.getContext('2d');el.width=w*2;el.height=h*2;c.scale(2,2)
 function shape(d,color,line,size){let path=new Path2D(d);if(color){c.fillStyle=color;c.fill(path)}if(line){c.lineWidth=size;c.strokeStyle=line;c.lineCap='round';c.stroke(path)}}
 function oval(x,y,rx,ry,col,rot=0){c.fillStyle=col;c.beginPath();c.ellipse(x,y,rx,ry,rot,0,7);c.fill()}
 function gradient(a,b,y=0,hh=h){let g=c.createLinearGradient(0,y,0,hh);g.addColorStop(0,a);g.addColorStop(1,b);return g}
 function rect(x,y,width,height,col,r=0){c.fillStyle=col;c.beginPath();c.roundRect(x,y,width,height,r);c.fill()}
 let SEED=346;
 function rnd(){SEED=SEED*16807%2147483647;return SEED/2147483647}
 if(kind==='avatar'){
 let [bg,skin,hair,shirt]=[['#e6c4a2','#b47248','#2c2321','#1b515d'],['#f5c7bb','#f4bb8d','#522d29','#9e454e'],['#bbdcd9','#ad693b','#231e21','#574188'],['#d9d0f0','#98512f','#282025','#faaf5d'],['#f2dbac','#edbb92','#4c3029','#464849'],['#c7dae8','#da9565','#261f20','#b7664b']][n%6];
 rect(0,0,100,100,bg);if(n%2){oval(50,52,36,45,hair);if(n===3)for(let i=0;i<12;i++)oval(50+31*Math.cos(i*.524),47+34*Math.sin(i*.524),14,14,hair)}
 shape('M3 105Q5 77 37 75L60 75Q94 78 98 105Z',shirt);rect(40,57,20,29,skin,8);oval(50,47,26,31,skin);oval(25,49,5,7,skin);oval(75,49,5,7,skin);
 shape(n%2?'M21 44Q13 14 47 11Q81 4 81 48Q65 41 58 24Q48 40 21 44':'M24 49Q14 34 23 21Q25 9 35 12Q55 1 69 11Q84 15 76 49L70 34L66 27Q49 37 31 30Z',hair);
 if(!n||n===2)shape('M26 51Q35 68 41 61Q50 58 60 62Q67 64 74 51Q72 78 51 79Q29 78 26 51',hair)
 for(let x of [39,61]){oval(x,47,2.6,3.8,'#271f1f');oval(x,39,6,1.65,hair);if(n===0||n===4){c.beginPath();c.arc(x,47,9,0,7);c.lineWidth=2;c.strokeStyle='#222';c.stroke()}}
 shape('M43 64Q51 71 58 63',null,'#fff7ed',3)
 }else if(kind==='hero'){
 rect(0,0,w,h,gradient('#bde6e1','#fff4ce',0,171));oval(361,86,40,40,'#fff0b2');oval(361,86,34,34,'#ffda86')
 function cloud(x,y,s){c.save();c.translate(x,y);c.scale(s,s);shape('M-65 0 Q-61 -10 -38 -8 C-34 -28 -5 -25 -4 -18 Q12 -39 31 -12 Q48 -15 53 -6 Q70 -4 74 0Z','#ffffffe6');c.restore()}
 cloud(77,55,.84);cloud(420,102,.75);cloud(282,52,.41)
 shape('M0 142L58 106L93 113L158 72L236 127L280 134L321 117L348 127L409 95L438 107L500 76V240H0','#9ccfc2')
 shape('M127 92L158 72L191 96L171 90L161 93L154 85L147 91Z','#edf5e5')
 shape('M0 107Q62 133 105 129T241 162Q375 146 500 99V240H0','#70b7a7')
 shape('M0 132Q106 167 212 161Q390 155 500 142V240H0','#e4eece')
 shape('M0 146Q84 125 243 190Q412 119 500 138V240H0','#429883')
 shape('M0 144Q101 167 211 188T500 148V240H0','#93c67f')
 shape('M0 167Q144 218 265 195T500 153V240H0','#5ba571')
 function tree(x,y,a,col){c.save();c.translate(x,y);c.scale(a,a);shape('M0 -80L-12 -48L-6 -50L-19 -28L-11 -31L-24 -6L-2 -9L-2 0L2 0L2 -9L21 -6L11 -30L17 -28L6 -50L11 -47Z',col);c.restore()}
 for(let i=0;i<45;i++){let x=rnd()*500;tree(x,193-Math.abs(245-x)*.125,rnd()*.5+.16,'#31846d')}
 for(let i=0;i<30;i++){let x=i%2?rnd()*145:500-rnd()*145;tree(x,212-Math.abs(250-x)*.103,(Math.abs(250-x)/200)*(.4+rnd()*.65),'#14645a')}
 shape('M0 175Q70 197 142 187Q201 183 275 192Q389 205 500 163V240H0','#2d8562')
 for(let i=0;i<420;i++){let x=rnd()*500,y=195+rnd()*48;oval(x,y,1+rnd()*2,rnd()*6+1,['#197052','#97bb53','#71ae65','#17614e'][i%4],rnd()*2-1);if(i%8===0)oval(x,y-6,3,3,i%3?'#ffdd77':'#fff9d8')}
 for(let [x,y,s] of [[99,93,1],[118,81,.66],[398,52,.86]]){c.save();c.translate(x,y);c.scale(s,s);shape('M-7 -3Q-2 -3 0 1Q3 -4 8 -5',null,'#317068',2.5);c.restore()}
 oval(250,214,91,10,'#14544577')
 c.save();c.translate(246,141);c.rotate(-.066);
 const body=gradient('#fffef3','#e0efda',-66,69)
 shape('M-54 18C-79 21 -73 0 -87 -2C-112 -4 -98 42 -58 49Z',body,'#24554c',3.6)
 shape('M51 25C95 19 97 65 70 57L53 42Z',body,'#24554c',3.6)
 shape('M-11 -57 Q-30 -62 -26 -77 Q-8 -79 -4 -62 Q-2 -86 23 -88 Q26 -67 -6 -57','#2a8565','#215749',3.7)
 shape('M-66 8C-66 -80 61 -82 66 5Q71 26 68 46Q60 85 3 67Q-59 84 -69 48Q-73 34 -66 8',body,'#24554c',4)
 shape('M-54 -25Q-18 -73 37 -37',null,'#fff',4)
 for(let x of [-24,24]){oval(x,2,5.5,9,'#163832');oval(x-1,-1,1.6,2,'white');oval(x*1.62,15,10,5.6,'#ffad8e')}
 shape('M-7 14Q-1 24 7 14',null,'#163832',3.7)
 shape('M-60 32Q0 51 62 31L59 48Q4 67 -60 47Z','#ffa44e','#794626',3)
 shape('M30 53L49 47L67 76L46 79Z','#fc8846','#794626',3)
 c.restore();
 for(let [x,y,s] of [[159,91,1],[330,128,.85],[305,83,.56],[136,130,.55]]){c.save();c.translate(x,y);c.scale(s,s);shape('M0 -13Q2 -2 10 0Q1 1 0 14Q-1 2 -10 0Q-2 -2 0 -13','#fff6c4','#996325',1.8);c.restore()}
 for(let i=0;i<47000;i++)rect(rnd()*500,rnd()*240,1.1,1.2,rnd()>.52?'#fff1':'#1231')
 }else{
 rect(0,0,500,h,gradient('#ccbdf6','#f3d0c0'));oval(100,95,60,60,'#ffe4b1');
 for(let i=0;i<4;i++){c.save();c.translate(0,i*32);shape('M0 97L60 77L96 87L177 55L256 122L400 41L500 72V247H0',['#ae97d4','#8069ae','#524e88','#33345b'][i]);c.restore()}
 c.save();c.translate(260,15);c.rotate(.17);rect(-12,0,158,289,'#211c35',24);rect(-6,6,146,278,gradient('#8279da','#ffbdad'),20);oval(65,92,22,22,'#ffdc8b');shape('M-6 126L51 85L81 115L140 72V240H-6','#7356ae');shape('M-6 105L98 148L140 119V250H-6','#252148');rect(47,11,44,10,'#211c35',8);c.fillStyle='white';c.font='bold 25px sans-serif';c.fillText('Explore',9,159);c.fillText('the wild.',9,186);c.restore()
 }
 return el.toDataURL()
}
const art=illustration('hero'),cover=illustration('cover'),faces=[0,1,2,3,4,5].map(i=>illustration('avatar',i))
