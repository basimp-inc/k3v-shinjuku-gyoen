// noren.js — 風の幕(暖簾転場)  503 viewer 用モジュール
// 使い方(index.html):
//   import { createNoren } from './noren.js';
//   const noren = await createNoren({ canvas, texL:'noren_L.webp', texR:'noren_R.webp', speed:0.35 });
//   noren.play({ from:'明', to:'夕映', onClosed:async()=>{…新しい境を読み込む…}, onDolly:(u,bow)=>{…}, onDone:()=>{…} });
//   毎フレーム noren.step(now) を呼ぶ(three.js の setAnimationLoop の中)。
// 流れ: 掛ける(竿ごと降ろす) → 静止(幕の向こうで境を入れ替え、光が変わる) → 底の角を外上へ掛け上げ → 静止 → 推進(遠景→元の視点)
// speed: 1.0 = 実速 / 0.35 = デモの「慢动作 ×0.35」と同じ速さ

// ---------- 五境:布の受光 ----------
const LIGHTS={
 '明':  {amb:[0.70,0.72,0.74],key:[0.95,0.95,0.92],kdir:[-0.45,0.35,0.82],back:[1.0,1.0,0.96],bint:0.55,bdir:[0.25,0.15,-0.95],lamp:[0,0,0],lampI:0,slat:0,open:1,sheen:[0.55,0.62,0.72],vig:0.10},
 '朧':  {amb:[0.30,0.32,0.37],key:[0.42,0.45,0.52],kdir:[-0.45,0.35,0.82],back:[1.0,0.98,0.92],bint:1.05,bdir:[0.35,0.12,-0.93],lamp:[0,0,0],lampI:0,slat:1,open:0.42,sheen:[0.40,0.46,0.58],vig:0.30},
 '陰翳':{amb:[0.20,0.22,0.27],key:[0.30,0.33,0.40],kdir:[-0.45,0.35,0.82],back:[0.80,0.88,1.0],bint:0.30,bdir:[0.25,0.15,-0.95],lamp:[0,0,0],lampI:0,slat:0,open:0,sheen:[0.30,0.36,0.48],vig:0.42},
 '夕映':{amb:[0.58,0.45,0.35],key:[0.92,0.66,0.44],kdir:[-0.70,0.25,0.66],back:[1.0,0.62,0.30],bint:1.15,bdir:[0.62,0.18,-0.76],lamp:[0,0,0],lampI:0,slat:0,open:1,sheen:[0.80,0.55,0.35],vig:0.28},
 '行灯':{amb:[0.16,0.135,0.115],key:[0.30,0.22,0.15],kdir:[0.3,0.2,0.93],back:[1.0,0.72,0.36],bint:0.30,bdir:[0.6,0.1,-0.8],lamp:[0.62,1.28,-0.85],lampI:4.5,slat:0,open:1,sheen:[0.55,0.40,0.25],vig:0.55},
};
// ---------- 小さな行列/ベクトル ----------
const M4={
  persp(fovy,asp,n,f){const t=1/Math.tan(fovy/2),o=new Float32Array(16);o[0]=t/asp;o[5]=t;o[10]=(f+n)/(n-f);o[11]=-1;o[14]=2*f*n/(n-f);return o;},
  look(e,c,up){const z=V.norm(V.sub(e,c)),x=V.norm(V.cross(up,z)),y=V.cross(z,x);const o=new Float32Array(16);
    o[0]=x[0];o[4]=x[1];o[8]=x[2];o[1]=y[0];o[5]=y[1];o[9]=y[2];o[2]=z[0];o[6]=z[1];o[10]=z[2];
    o[12]=-V.dot(x,e);o[13]=-V.dot(y,e);o[14]=-V.dot(z,e);o[15]=1;return o;},
  mul(a,b){const o=new Float32Array(16);for(let i=0;i<4;i++)for(let j=0;j<4;j++){let s=0;for(let k=0;k<4;k++)s+=a[k*4+j]*b[i*4+k];o[i*4+j]=s;}return o;}
};
const V={sub:(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],add:(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],scale:(a,s)=>[a[0]*s,a[1]*s,a[2]*s],
  dot:(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross:(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],
  norm(a){const l=Math.hypot(a[0],a[1],a[2])||1;return [a[0]/l,a[1]/l,a[2]/l];},lerp:(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]};
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x)), sm=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);}, lerp=(a,b,t)=>a+(b-a)*t;
const eio=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;
// ---------- 布(XPBD) ----------
let ROD_Y=1.75, HEM_Y=0.93, PW=0.63, NY=34, DROP_H=0.55, SEAM=-0.003; const NX=26, DROP_Z=0.0;   // SEAM:二幅の内縁の間(負=重なり)   // 竖屏(手机)では createNoren で長い布に差し替える
// 竖屏:細長い二幅(0.37m x 1.69m)に縦書きの字。視点は少し退いて幅が画面に収まるように
const PORTRAIT={ROD_Y:2.20, HEM_Y:0.51, PW:0.37, NY:52, DROP_H:1.3, camZ:1.40, halfW:0.355, fovMax:70*Math.PI/180, corner:[0.26,1.30,-0.26], seam:-0.0015};   // seam:右幅の内縁を 1.5mm だけ左幅の裏へ(継ぎ目に髪の毛ほどの隙も出さない)。開く時は見えない仕切りで交差させない   // 掛け上げ先:長い布は竿の端まで上げると折り目が重なって汚いので、横の房掛けへ(中ほどの高さで脇へ寄せる)
class Cloth{
  constructor(side){ // side:-1 左幅(x<0) / +1 右幅(x>0)
    this.side=side; this.n=NX*NY; const n=this.n;
    this.pos=new Float32Array(n*3); this.prev=new Float32Array(n*3); this.vel=new Float32Array(n*3); this.rest=new Float32Array(n*3);
    this.w=new Float32Array(n); this.nor=new Float32Array(n*3); this.ao=new Float32Array(n); this.uv=new Float32Array(n*2);
    const x0 = SEAM<0 ? (side<0 ? -PW : SEAM) : (side<0 ? -PW-SEAM/2 : SEAM/2);   // 横:右幅は 3mm だけ左幅の裏に重なる(隙間の抜けを塞ぐ)。竖屏:二幅の間を SEAM あけて、内縁同士が交差しないように
    for(let j=0;j<NY;j++)for(let i=0;i<NX;i++){const k=j*NX+i;
      const u=i/(NX-1), v=j/(NY-1);
      this.rest[k*3]=x0+u*PW; this.rest[k*3+1]=ROD_Y-v*(ROD_Y-HEM_Y); this.rest[k*3+2]=side<0?0.0:-0.002;
      this.uv[k*2]=u; this.uv[k*2+1]=v;
      this.w[k]= j===0 ? 0 : 1/0.00016;                 // 上辺は竿に固定 / 粒子質量 0.16g (0.25kg/m²)
    }
    const I=[],J=[],L=[],A=[];
    const add=(a,b,al)=>{I.push(a);J.push(b);const dx=this.rest[a*3]-this.rest[b*3],dy=this.rest[a*3+1]-this.rest[b*3+1],dz=this.rest[a*3+2]-this.rest[b*3+2];L.push(Math.hypot(dx,dy,dz));A.push(al);};
    const id=(i,j)=>j*NX+i;
    for(let j=0;j<NY;j++)for(let i=0;i<NX;i++){
      if(i+1<NX) add(id(i,j),id(i+1,j),0);            // 横
      if(j+1<NY) add(id(i,j),id(i,j+1),0);            // 縦
    }
    for(let j=0;j<NY;j++)for(let i=0;i<NX;i++){
      if(i+1<NX&&j+1<NY){add(id(i,j),id(i+1,j+1),0.0015);add(id(i+1,j),id(i,j+1),0.0015);}   // せん断
      if(i+2<NX) add(id(i,j),id(i+2,j),0.06);         // 曲げ(横)
      if(j+2<NY) add(id(i,j),id(i,j+2),0.06);         // 曲げ(縦)
    }
    this.cI=new Int32Array(I);this.cJ=new Int32Array(J);this.cL=new Float32Array(L);this.cA=new Float32Array(A);this.nc=I.length;
    this.nStruct=A.filter(x=>x===0).length;
    const idx=[];for(let j=0;j<NY-1;j++)for(let i=0;i<NX-1;i++){const a=id(i,j),b=id(i+1,j),c=id(i,j+1),d=id(i+1,j+1);idx.push(a,c,b,b,c,d);}
    this.idx=new Uint16Array(idx);
    this.pos.set(this.rest);this.prev.set(this.rest);
  }
  reset(off){ const n=this.n,b=this.base||this.rest;
    for(let k=0;k<n;k++){this.pos[k*3]=b[k*3];this.pos[k*3+1]=b[k*3+1]+off;this.pos[k*3+2]=b[k*3+2];}
    this.prev.set(this.pos); this.vel.fill(0); }
  settle(steps,h){ // 重力下の平衡形を求める
    this.pos.set(this.rest);this.prev.set(this.rest);this.vel.fill(0);
    const env={t:0,wind:0,drag:0,dragN:0,rodOff:0};
    for(let s=0;s<steps;s++){this.vel.fill(0);this.integrate(h,env);this.solve(h);this.solve(h,0,this.nStruct);this.prev.set(this.pos);}
    this.base=this.pos.slice();this.vel.fill(0);
  }
  integrate(h,env){
    const p=this.pos,v=this.vel,w=this.w,n=this.n,nr=this.nor;
    for(let k=0;k<n;k++){ if(w[k]===0){p[k*3]=this.rest[k*3];p[k*3+1]=this.rest[k*3+1]+env.rodOff;p[k*3+2]=this.rest[k*3+2]+env.rodOff/DROP_H*DROP_Z;this.prev[k*3]=p[k*3];this.prev[k*3+1]=p[k*3+1];this.prev[k*3+2]=p[k*3+2];continue;}
      const x=p[k*3],y=p[k*3+1],z=p[k*3+2];
      let vx=v[k*3],vy=v[k*3+1]-9.81*h,vz=v[k*3+2];
      const vv=((k/NX)|0)/(NY-1);
      const wind=env.wind*(0.4+0.6*vv)*(Math.sin(env.t*2.1+x*3.0+vv*4.0)*0.6+Math.sin(env.t*3.7-x*5.0)*0.4);
      vz+=wind*h+(env.push||0)*h*vv;
      const nx=nr[k*3],ny=nr[k*3+1],nz=nr[k*3+2]; const vn=vx*nx+vy*ny+vz*nz; const kn=Math.min(1,env.dragN*h);
      vx-=nx*vn*kn;vy-=ny*vn*kn;vz-=nz*vn*kn;
      const kd=1-env.drag*h; vx*=kd;vy*=kd;vz*=kd;
      this.prev[k*3]=x;this.prev[k*3+1]=y;this.prev[k*3+2]=z;
      p[k*3]=x+vx*h;p[k*3+1]=y+vy*h;p[k*3+2]=z+vz*h;
    }
  }
  solve(h,from=0,to=this.nc){
    const p=this.pos,w=this.w,I=this.cI,J=this.cJ,L=this.cL,A=this.cA,h2=h*h;
    for(let c=from;c<to;c++){const a=I[c],b=J[c];const wa=w[a],wb=w[b];const ws=wa+wb;if(ws===0)continue;
      const dx=p[a*3]-p[b*3],dy=p[a*3+1]-p[b*3+1],dz=p[a*3+2]-p[b*3+2];const d=Math.hypot(dx,dy,dz);if(d<1e-7)continue;
      const C=d-L[c];const dl=-C/(ws+A[c]/h2);const s=dl/d;
      p[a*3]+=dx*s*wa;p[a*3+1]+=dy*s*wa;p[a*3+2]+=dz*s*wa;
      p[b*3]-=dx*s*wb;p[b*3+1]-=dy*s*wb;p[b*3+2]-=dz*s*wb;}
  }
  collide(cols,h){
    const p=this.pos,pr=this.prev,w=this.w;
    for(const c of cols){
      for(let k=0;k<this.n;k++){ if(w[k]===0)continue;
        let x=p[k*3],y=p[k*3+1],z=p[k*3+2];
        let qx=c.a[0],qy=c.a[1],qz=c.a[2];
        const ex=c.b[0]-c.a[0],ey=c.b[1]-c.a[1],ez=c.b[2]-c.a[2];const el=ex*ex+ey*ey+ez*ez;
        if(el>1e-9){let t=((x-qx)*ex+(y-qy)*ey+(z-qz)*ez)/el;t=clamp(t,0,1);qx+=ex*t;qy+=ey*t;qz+=ez*t;}
        const dx=x-qx,dy=y-qy,dz=z-qz;const d=Math.hypot(dx,dy,dz);const R=c.r+0.004;
        if(d<R){const s=(d<1e-6)?0:1/d;const nx=dx*s,ny=dy*s,nz=dz*s;
          x=qx+nx*R;y=qy+ny*R;z=qz+nz*R;p[k*3]=x;p[k*3+1]=y;p[k*3+2]=z;
          const vx=(x-pr[k*3])/h-c.v[0],vy=(y-pr[k*3+1])/h-c.v[1],vz=(z-pr[k*3+2])/h-c.v[2];
          const vn=vx*nx+vy*ny+vz*nz;const tx=vx-nx*vn,ty=vy-ny*vn,tz=vz-nz*vn;const mu=1-c.mu;
          pr[k*3]=x-h*(c.v[0]+tx*mu+nx*Math.max(vn,0));pr[k*3+1]=y-h*(c.v[1]+ty*mu+ny*Math.max(vn,0));pr[k*3+2]=z-h*(c.v[2]+tz*mu+nz*Math.max(vn,0));}
      }
    }
  }
  finish(h){const p=this.pos,pr=this.prev,v=this.vel;for(let k=0;k<this.n*3;k++)v[k]=(p[k]-pr[k])/h;}
  damp(k,ks=0.6){ // 内部減衰:(1) 拘束方向の相対速度を落とす (2) 隣同士の速度を平均へ寄せる
    const v=this.vel,w=this.w,n=this.n,p=this.pos,acc=this._acc||(this._acc=new Float32Array(n*3)),cnt=this._cnt||(this._cnt=new Float32Array(n));
    const I=this.cI,J=this.cJ;
    for(let c=0;c<this.nStruct;c++){const a=I[c],b=J[c];const wa=w[a],wb=w[b],ws=wa+wb;if(ws===0)continue;
      let dx=p[a*3]-p[b*3],dy=p[a*3+1]-p[b*3+1],dz=p[a*3+2]-p[b*3+2];const d=Math.hypot(dx,dy,dz)||1;dx/=d;dy/=d;dz/=d;
      const vr=(v[a*3]-v[b*3])*dx+(v[a*3+1]-v[b*3+1])*dy+(v[a*3+2]-v[b*3+2])*dz;const f=vr*ks;
      v[a*3]-=dx*f*wa/ws;v[a*3+1]-=dy*f*wa/ws;v[a*3+2]-=dz*f*wa/ws;v[b*3]+=dx*f*wb/ws;v[b*3+1]+=dy*f*wb/ws;v[b*3+2]+=dz*f*wb/ws;}
    acc.fill(0);cnt.fill(0);
    for(let j=0;j<NY;j++)for(let i=0;i<NX;i++){const a=j*NX+i;
      if(i+1<NX){const b=a+1;for(let d=0;d<3;d++){acc[a*3+d]+=v[b*3+d];acc[b*3+d]+=v[a*3+d];}cnt[a]++;cnt[b]++;}
      if(j+1<NY){const b=a+NX;for(let d=0;d<3;d++){acc[a*3+d]+=v[b*3+d];acc[b*3+d]+=v[a*3+d];}cnt[a]++;cnt[b]++;}}
    for(let a=0;a<n;a++){if(w[a]===0||cnt[a]===0)continue;const inv=1/cnt[a];for(let d=0;d<3;d++){const avg=acc[a*3+d]*inv;v[a*3+d]+=(avg-v[a*3+d])*k;}}
  }
  normals(){
    const p=this.pos,nr=this.nor,ao=this.ao;
    for(let j=0;j<NY;j++)for(let i=0;i<NX;i++){const k=j*NX+i;
      const i0=Math.max(i-1,0),i1=Math.min(i+1,NX-1),j0=Math.max(j-1,0),j1=Math.min(j+1,NY-1);
      const a=j*NX+i0,b=j*NX+i1,c=j0*NX+i,d=j1*NX+i;
      const ux=p[b*3]-p[a*3],uy=p[b*3+1]-p[a*3+1],uz=p[b*3+2]-p[a*3+2];
      const vx=p[d*3]-p[c*3],vy=p[d*3+1]-p[c*3+1],vz=p[d*3+2]-p[c*3+2];
      let nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
      const l=Math.hypot(nx,ny,nz)||1;nx=-nx/l;ny=-ny/l;nz=-nz/l;
      nr[k*3]=nx;nr[k*3+1]=ny;nr[k*3+2]=nz;
    }
    const tmp=this._ntmp||(this._ntmp=new Float32Array(this.n*3));tmp.set(nr);
    for(let j=0;j<NY;j++)for(let i=0;i<NX;i++){const k=j*NX+i;const i0=Math.max(i-1,0),i1=Math.min(i+1,NX-1),j0=Math.max(j-1,0),j1=Math.min(j+1,NY-1);
      let sx=tmp[k*3]*2,sy=tmp[k*3+1]*2,sz=tmp[k*3+2]*2;for(const q of [j*NX+i0,j*NX+i1,j0*NX+i,j1*NX+i]){sx+=tmp[q*3];sy+=tmp[q*3+1];sz+=tmp[q*3+2];}
      const l=Math.hypot(sx,sy,sz)||1;nr[k*3]=sx/l;nr[k*3+1]=sy/l;nr[k*3+2]=sz/l;}
    for(let j=0;j<NY;j++)for(let i=0;i<NX;i++){const k=j*NX+i;
      const i0=Math.max(i-1,0),i1=Math.min(i+1,NX-1),j0=Math.max(j-1,0),j1=Math.min(j+1,NY-1);
      let s=0;for(const q of [j*NX+i0,j*NX+i1,j0*NX+i,j1*NX+i]){s+=1-(nr[k*3]*nr[q*3]+nr[k*3+1]*nr[q*3+1]+nr[k*3+2]*nr[q*3+2]);}
      ao[k]=clamp(1-s*1.6,0.35,1);
    }
  }
}
// ---------- WebGL ----------
const CLOTH_VS=`#version 300 es
precision highp float;layout(location=0) in vec3 aPos;layout(location=1) in vec3 aNor;layout(location=2) in vec2 aUV;layout(location=3) in float aAO;uniform mat4 uVP;out vec3 vP;out vec3 vN;out vec2 vUV;out float vAO;
void main(){vP=aPos;vN=aNor;vUV=aUV;vAO=aAO;gl_Position=uVP*vec4(aPos,1.0);}`;
const CLOTH_FS=`#version 300 es
precision highp float;in vec3 vP;in vec3 vN;in vec2 vUV;in float vAO;out vec4 o;
uniform sampler2D uTex;uniform vec3 uCam;uniform vec3 uAmb,uKey,uKdir,uBack,uBdir,uLamp,uSheen;uniform float uBint,uLampI,uSlat,uOpen,uVig,uRim,uT;uniform vec2 uRes;
void main(){
  vec3 Ng=normalize(vN); vec3 N=Ng; bool front=gl_FrontFacing; if(!front)N=-N;
  vec3 Vv=normalize(uCam-vP);
  vec3 tex=texture(uTex,vUV).rgb;
  float lum=dot(tex,vec3(0.3,0.59,0.11)); float letter=clamp((texture(uTex,vUV).a-0.25)/0.75,0.0,1.0);   // 文字マスクはアルファに(0.25..1)
  vec3 alb=tex;
  if(!front){ vec3 plain=mix(textureLod(uTex,vUV,6.0).rgb,vec3(0.17,0.22,0.33),0.6); vec3 soft=textureLod(uTex,vUV,2.0).rgb;
    alb=mix(plain,soft,0.28); letter*=0.35;}
  if(uRim>0.5){alb*=0.80;}                                                                  // 三つ折りの縁:同じ藍、少し影
  vec3 Lk=normalize(uKdir); float ndl=dot(N,Lk); float wrapd=clamp((ndl+0.45)/1.45,0.0,1.0);
  vec3 dif=uAmb+uKey*wrapd; if(!front&&uRim<0.5) dif+=uKey*0.35; dif*=mix(0.55,1.0,vAO);
  float ndv=max(dot(N,Vv),0.0); float sh=pow(1.0-ndv,2.6)*(0.35+0.65*wrapd)*(front?1.0:0.0); if(uRim>0.5) sh=0.0;   // 縁の帯は掠射光を拾わない(白い線にならない)
  vec3 col=alb*dif + uSheen*sh*0.09*mix(0.6,1.0,vAO);
  float T=0.07+0.19*letter;
  vec3 Lb=normalize(uBdir); float bt=pow(abs(dot(Ng,Lb)),0.6);
  vec3 back=uBack*uBint*bt;
  vec3 toL=uLamp-vP; float dl=length(toL); float lampT=uLampI*abs(dot(Ng,toL/dl))/(1.0+2.5*dl*dl);
  back+=uBack*lampT;
  float slatL=0.0;
  if(uSlat>0.0){float xw=clamp((vP.x+0.63)/1.26,0.0,1.0); float per=0.19-0.08*xw; float fx=fract(xw/per+0.35); float pen=0.08+0.10*xw;
    float band=1.0-smoothstep(uOpen*0.5-pen,uOpen*0.5+pen,abs(fx-0.5)); float fall=1.0-0.6*xw;
    slatL=uSlat*band*fall*(0.45+0.55*lum)*0.55*mix(0.6,1.0,vAO);}
  vec3 tint=mix(vec3(0.55,0.62,0.95),vec3(1.0,0.97,0.90),letter);
  col+=back*T*tint*mix(0.7,1.0,vAO);
  col+=vec3(1.0,0.96,0.87)*slatL;
  if(!front) col*=0.92;
  float v=length((gl_FragCoord.xy/uRes)-vec2(0.5,0.45)); col*=1.0-uVig*smoothstep(0.35,0.9,v);
  o=vec4(col,1.0);}`;
const SOLID_VS=`#version 300 es
precision highp float;layout(location=0) in vec3 aPos;layout(location=1) in vec3 aNor;uniform mat4 uVP;uniform float uOffY,uOffZ;out vec3 vP;out vec3 vN;void main(){vP=aPos+vec3(0.0,uOffY,uOffZ);vN=aNor;gl_Position=uVP*vec4(vP,1.0);}`;
const SOLID_FS=`#version 300 es
precision highp float;in vec3 vP;in vec3 vN;out vec4 o;uniform vec3 uCol,uCam,uAmb,uKey,uKdir;uniform float uRimK;
void main(){vec3 N=normalize(vN);if(!gl_FrontFacing)N=-N;vec3 Vv=normalize(uCam-vP);float wd=clamp((dot(N,normalize(uKdir))+0.4)/1.4,0.0,1.0);
  float rim=pow(1.0-max(dot(N,Vv),0.0),3.0)*uRimK; vec3 col=uCol*(uAmb+uKey*wd)+rim*uKey*0.5; o=vec4(col,1.0);}`;
const OVER_VS=`#version 300 es
precision highp float;layout(location=0) in vec2 a;out vec2 v;void main(){v=a*0.5+0.5;gl_Position=vec4(a,0.0,1.0);}`;
const OVER_FS=`#version 300 es
precision highp float;in vec2 v;out vec4 o;uniform vec3 uCol;uniform float uA;
void main(){float d=length(v-vec2(0.5,0.5));float a=uA*(0.55+0.45*smoothstep(0.1,0.7,d));o=vec4(uCol,a);}`;
function prog(gl,vs,fs){const sh=(t,s)=>{const o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(o));return o;};
  const p=gl.createProgram();gl.attachShader(p,sh(gl.VERTEX_SHADER,vs));gl.attachShader(p,sh(gl.FRAGMENT_SHADER,fs));gl.linkProgram(p);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(p));
  const U={};const n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);for(let i=0;i<n;i++){const u=gl.getActiveUniform(p,i);U[u.name]=gl.getUniformLocation(p,u.name);}return {p,U};}
async function loadTex(gl,src){
  let im;
  try{ const r=await fetch(src); if(!r.ok) throw new Error(r.status); const bl=await r.blob();
    im=await createImageBitmap(bl,{premultiplyAlpha:'none',colorSpaceConversion:'none'}); }
  catch(e){ im=await new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=()=>rej(new Error('暖簾の画像が読めません: '+src));i.src=src;}); }
  const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,im);gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  const ext=gl.getExtension('EXT_texture_filter_anisotropic');if(ext)gl.texParameterf(gl.TEXTURE_2D,ext.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(8,gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  if(im.close)im.close(); return t;}
function capsuleMesh(a,b,r,seg=12,rings=5){const P=[],N=[],I=[];const ax=V.norm(V.sub(b,a));let up=Math.abs(ax[1])<0.9?[0,1,0]:[1,0,0];const t1=V.norm(V.cross(up,ax)),t2=V.cross(ax,t1);
  const push=(c,dirs)=>{for(let s=0;s<=seg;s++){const th=s/seg*Math.PI*2;const d=V.add(V.scale(t1,Math.cos(th)),V.scale(t2,Math.sin(th)));const n=V.norm(V.add(V.scale(d,dirs[0]),V.scale(ax,dirs[1])));P.push(...V.add(c,V.scale(n,r)));N.push(...n);}};
  for(let k=0;k<=rings;k++){const ph=-Math.PI/2+(k/rings)*Math.PI/2;push(a,[Math.cos(ph),Math.sin(ph)]);}
  for(let k=0;k<=rings;k++){const ph=(k/rings)*Math.PI/2;push(b,[Math.cos(ph),Math.sin(ph)]);}
  const rows=(rings+1)*2;for(let r0=0;r0<rows-1;r0++)for(let s=0;s<seg;s++){const a0=r0*(seg+1)+s,b0=a0+1,c0=a0+seg+1,d0=c0+1;I.push(a0,c0,b0,b0,c0,d0);}
  return {P:new Float32Array(P),N:new Float32Array(N),I:new Uint16Array(I)};}
function ringMesh(c,rr,tr,segs=20,segt=8,width=null){
  const P=[],N=[],I=[];for(let i=0;i<=segs;i++){const th=i/segs*Math.PI*2;const cy=Math.cos(th)*rr,cz=Math.sin(th)*rr;
    for(let j=0;j<=segt;j++){const ph=j/segt*Math.PI*2;const nx=Math.cos(ph)*(width?0.3:1),ny=Math.sin(ph)*Math.cos(th),nz=Math.sin(ph)*Math.sin(th);
      const wx=width?(Math.cos(ph)*width/2):(Math.cos(ph)*tr);P.push(c[0]+wx,c[1]+cy+ny*tr,c[2]+cz+nz*tr);N.push(nx,ny,nz);}}
  for(let i=0;i<segs;i++)for(let j=0;j<segt;j++){const a=i*(segt+1)+j,b=a+segt+1;I.push(a,b,a+1,a+1,b,b+1);}return {P:new Float32Array(P),N:new Float32Array(N),I:new Uint16Array(I)};}
function mergeMeshes(list){let P=[],N=[],I=[],off=0;for(const m of list){P.push(...m.P);N.push(...m.N);for(const i of m.I)I.push(i+off);off+=m.P.length/3;}return {P:new Float32Array(P),N:new Float32Array(N),I:new Uint32Array(I)};}

// ---------- 本体 ----------
export async function createNoren({canvas, texL='noren_L.webp', texR='noren_R.webp', texPL=null, texPR=null, portrait=null, corner=null, speed=0.35, dropSpeed=2.0, holdMin=0.25, lightT=0.7, maxDpr=2}){
  if(portrait==null) portrait = innerHeight > innerWidth*1.15;            // 竖屏(手机):幅で収めると字が切れるので、長い布と縦書きの字
  if(portrait && texPL && texPR){ ROD_Y=PORTRAIT.ROD_Y; HEM_Y=PORTRAIT.HEM_Y; PW=PORTRAIT.PW; NY=PORTRAIT.NY; DROP_H=PORTRAIT.DROP_H; SEAM=PORTRAIT.seam; texL=texPL; texR=texPR; } else portrait=false;
  const camZ=portrait?PORTRAIT.camZ:0.69, halfW=portrait?PORTRAIT.halfW:0.60, fovMax=portrait?PORTRAIT.fovMax:52*Math.PI/180;
  const gl=canvas.getContext('webgl2',{alpha:true,premultipliedAlpha:false,antialias:true});
  if(!gl) throw new Error('WebGL2 が使えません');
  const PC=prog(gl,CLOTH_VS,CLOTH_FS),PS=prog(gl,SOLID_VS,SOLID_FS),PO=prog(gl,OVER_VS,OVER_FS);
  const [tL,tR]=await Promise.all([loadTex(gl,texL),loadTex(gl,texR)]);
  const cloths=[new Cloth(-1),new Cloth(1)];
  for(const c of cloths){c.settle(240,1/720);c.reset(0);c.normals();}   // 重力下の平衡形は一度だけ求める
  const stitch=[];if(!portrait)for(let j=0;j<Math.round(NY*0.12);j++)stitch.push([j*NX+(NX-1), j*NX+0]);   // 縫い合わせ:内縁の上部 12%(竖屏は無し:二幅が別々に脇へ開く)
  const STITCH_L=Math.hypot(cloths[0].rest[(NX-1)*3]-cloths[1].rest[0], 0, cloths[0].rest[(NX-1)*3+2]-cloths[1].rest[2]);
  function mkVAO(c,tex){const vao=gl.createVertexArray();gl.bindVertexArray(vao);
    const bp=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,bp);gl.bufferData(gl.ARRAY_BUFFER,c.pos,gl.DYNAMIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);
    const bn=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,bn);gl.bufferData(gl.ARRAY_BUFFER,c.nor,gl.DYNAMIC_DRAW);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,3,gl.FLOAT,false,0,0);
    const bu=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,bu);gl.bufferData(gl.ARRAY_BUFFER,c.uv,gl.STATIC_DRAW);gl.enableVertexAttribArray(2);gl.vertexAttribPointer(2,2,gl.FLOAT,false,0,0);
    const ba=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,ba);gl.bufferData(gl.ARRAY_BUFFER,c.ao,gl.DYNAMIC_DRAW);gl.enableVertexAttribArray(3);gl.vertexAttribPointer(3,1,gl.FLOAT,false,0,0);
    const bi=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,bi);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,c.idx,gl.STATIC_DRAW);
    gl.bindVertexArray(null);return {vao,bp,bn,ba,tex,n:c.idx.length};}
  const vaos=[mkVAO(cloths[0],tL),mkVAO(cloths[1],tR)];
  // 切り口の厚み帯(裾+外側の縁)
  const THICK=0.0035;
  function boundary(){const b=[];for(let i=0;i<NX;i++)b.push((NY-1)*NX+i);return b;}
  function sideCols(i){const b=[];for(let j=0;j<NY;j++)b.push(j*NX+i);return b;}
  const rims=cloths.map(c=>{const lists=c.side<0?[boundary(),sideCols(0)]:[boundary(),sideCols(NX-1).reverse()];
    const nv=lists.reduce((s,l)=>s+l.length*2,0);
    const P=new Float32Array(nv*3),N=new Float32Array(nv*3),U=new Float32Array(nv*2),A=new Float32Array(nv),I=[];let off=0;
    for(const l of lists){for(let q=0;q<l.length-1;q++){const a=off+q*2;I.push(a,a+1,a+2,a+2,a+1,a+3);}off+=l.length*2;}
    const vao=gl.createVertexArray();gl.bindVertexArray(vao);
    const bp=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,bp);gl.bufferData(gl.ARRAY_BUFFER,P,gl.DYNAMIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);
    const bn=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,bn);gl.bufferData(gl.ARRAY_BUFFER,N,gl.DYNAMIC_DRAW);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,3,gl.FLOAT,false,0,0);
    const bu=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,bu);gl.bufferData(gl.ARRAY_BUFFER,U,gl.DYNAMIC_DRAW);gl.enableVertexAttribArray(2);gl.vertexAttribPointer(2,2,gl.FLOAT,false,0,0);
    const ba=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,ba);gl.bufferData(gl.ARRAY_BUFFER,A,gl.DYNAMIC_DRAW);gl.enableVertexAttribArray(3);gl.vertexAttribPointer(3,1,gl.FLOAT,false,0,0);
    const bi=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,bi);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(I),gl.STATIC_DRAW);gl.bindVertexArray(null);
    return {lists,P,N,U,A,vao,bp,bn,bu,ba,n:I.length};});
  function updateRim(c,r){let v=0;const p=c.pos,nr=c.nor;
    for(const l of r.lists){for(let q=0;q<l.length;q++){const k=l[q];
      const x=p[k*3],y=p[k*3+1],z=p[k*3+2],nx=nr[k*3],ny=nr[k*3+1],nz=nr[k*3+2];
      const q2=l[Math.min(q+1,l.length-1)],q1=l[Math.max(q-1,0)];const ex=p[q2*3]-p[q1*3],ey=p[q2*3+1]-p[q1*3+1],ez=p[q2*3+2]-p[q1*3+2];
      let ox=ey*nz-ez*ny,oy=ez*nx-ex*nz,oz=ex*ny-ey*nx;const ol=Math.hypot(ox,oy,oz)||1;ox/=ol;oy/=ol;oz/=ol;
      for(let s=0;s<2;s++){const f=s?-THICK:0;r.P[v*3]=x+nx*f;r.P[v*3+1]=y+ny*f;r.P[v*3+2]=z+nz*f;r.N[v*3]=ox;r.N[v*3+1]=oy;r.N[v*3+2]=oz;r.U[v*2]=c.uv[k*2];r.U[v*2+1]=c.uv[k*2+1];r.A[v]=c.ao[k];v++;}}}
    gl.bindBuffer(gl.ARRAY_BUFFER,r.bp);gl.bufferSubData(gl.ARRAY_BUFFER,0,r.P);gl.bindBuffer(gl.ARRAY_BUFFER,r.bn);gl.bufferSubData(gl.ARRAY_BUFFER,0,r.N);
    gl.bindBuffer(gl.ARRAY_BUFFER,r.bu);gl.bufferSubData(gl.ARRAY_BUFFER,0,r.U);gl.bindBuffer(gl.ARRAY_BUFFER,r.ba);gl.bufferSubData(gl.ARRAY_BUFFER,0,r.A);}
  // 竿と乳
  const rodC=[0,ROD_Y+0.028,-0.004];
  const rod=capsuleMesh([-(PW+0.15),rodC[1],rodC[2]],[PW+0.15,rodC[1],rodC[2]],0.012,14,3);
  const loops=[];for(const c of cloths){for(let i=2;i<NX-1;i+=7){const x=c.rest[i*3];loops.push(ringMesh([x,rodC[1]-0.004,rodC[2]],0.024,0.004,18,8,0.026));}}
  const loopM=mergeMeshes(loops);
  function solidVAO(m){const vao=gl.createVertexArray();gl.bindVertexArray(vao);
    const bp=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,bp);gl.bufferData(gl.ARRAY_BUFFER,m.P,gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);
    const bn=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,bn);gl.bufferData(gl.ARRAY_BUFFER,m.N,gl.STATIC_DRAW);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,3,gl.FLOAT,false,0,0);
    const bi=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,bi);const u32=m.I instanceof Uint32Array;gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,m.I,gl.STATIC_DRAW);gl.bindVertexArray(null);return {vao,n:m.I.length,u32};}
  const rodV=solidVAO(rod),loopV=solidVAO(loopM);
  const ovB=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,ovB);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
  const ovVAO=gl.createVertexArray();gl.bindVertexArray(ovVAO);gl.bindBuffer(gl.ARRAY_BUFFER,ovB);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);gl.bindVertexArray(null);

  // ---- 状態 ----
  const CAM0=[0,1.35,camZ];
  const S={st:'idle',t0:0,from:'明',to:'夕映',cam:CAM0.slice(),lightT:0,rodOff:0,rodPrev:null,hooks:null,closed:false,ready:false,readyFrames:0,cornerFrom:null,cornerFromL:null};
  // 掛け上げ:0.02-0.12 角を取る / 0.12-0.74 きっぱり掛け上げ / 1.10 から推進(1.40) / 2.65 完  ※シミュレーション秒(実時間 = ÷speed)
  const T_B0=0.12, T_B1=0.74, T_HOLD2=1.10, CAM_T0=T_HOLD2, CAM_T=1.40, T_END=2.65, COVER_T=0.55;
  const CORNER_T=portrait?(corner||PORTRAIT.corner):[0.56,1.66,-0.34];                    // 掛け上げ先(竿の端)。布の後ろを通す → 表が外、折り目は裏側
  function camAt(t){const u=eio(clamp((t-CAM_T0)/CAM_T,0,1));const bow=Math.sin(Math.PI*clamp((t-CAM_T0-0.1)/1.2,0,1));return {cam:[0,1.35-0.04*bow,lerp(CAM0[2],-0.78,u)],u,bow};}
  function lightNow(){const A=LIGHTS[S.from]||LIGHTS['明'],B=LIGHTS[S.to]||LIGHTS['明'],t=S.lightT;const m=(k)=>Array.isArray(A[k])?V.lerp(A[k],B[k],t):lerp(A[k],B[k],t);
    const o={};for(const k in A)o[k]=m(k);return o;}
  let last=0, prevCols=null;
  function resize(){const dpr=Math.min(devicePixelRatio||1,maxDpr);const w=Math.max(1,canvas.clientWidth*dpr|0),h=Math.max(1,canvas.clientHeight*dpr|0);if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}}
  function step(now){
    if(S.st==='idle') return;
    const dtReal=Math.min((now-last)/1000,0.05)||0.016; last=now; let dt=dtReal*speed;
    S.tt+=(S.st==='drop'?dt*dropSpeed:dt);                                     // 掛けるときだけ別の速さ(開けるときは speed のまま)                                                                   // 時計は積算:読み込みで止まった分は飛ばさず、そこから続く
    const env={t:now/1000,wind:0,drag:0.9,dragN:9.0,rodOff:S.rodOff};
    let cols=[],grab=null;
    const tt=S.tt;   // シミュレーション秒(段階ごとに 0 から)
    if(S.st==='drop'){const u=clamp(tt/0.8,0,1);S.rodOff=DROP_H*Math.pow(1-u,3);
      for(const c of cloths)c.reset(S.rodOff);env.rodOff=S.rodOff;S.rodPrev=S.rodOff;
      if(!S.closed&&tt>=COVER_T){S.closed=true;                       // 幕が画面を覆った:裏で境を入れ替える(onClosed が返す Promise を待って開ける)
        let r=null;try{r=S.hooks.onClosed&&S.hooks.onClosed();}catch(e){console.error(e);}
        Promise.resolve(r).catch(e=>console.error(e)).then(()=>{S.ready=true;});}
      if(tt>0.95){S.rodOff=0;S.rodPrev=0;for(const c of cloths){c.reset(0);c.normals();}S.st='hold';S.tt=0;S.th=0;}}
    else if(S.st==='hold'){S.th+=dtReal;                                   // 静止:布は動かさない(物理も回さない → 揺れようがない)
      if(S.ready)S.readyFrames++;
      if(S.th>=holdMin&&S.ready&&S.readyFrames>=3){                        // 落ち着いて一息(読み込みが終わるまで)→ 光が変わる → 変わり切ったらすぐ開ける
        S.lightAcc+=dtReal; S.lightT=eio(clamp(S.lightAcc/lightT,0,1));
        if(S.lightT>=0.999){S.st='pass';S.tt=0;S.cornerFrom=null;S.cornerFromL=null;}}}
    else if(S.st==='pass'){env.drag=4.0;env.dragN=30;S.lightT=1;
      const ca=camAt(tt);const cam=ca.cam;S.cam=cam;
      if(S.hooks.onDolly)S.hooks.onDolly(ca.u,ca.bow);
      const body=[cam[0],0.45,cam[2]+0.11];
      cols=[{a:[cam[0],cam[1]+0.03,cam[2]+0.05],b:[cam[0],cam[1]+0.03,cam[2]+0.05],r:0.11,mu:0.5,v:[0,0,0]},{a:body,b:[body[0],1.40,body[2]],r:0.16,mu:0.6,v:[0,0,0]}];
      if(prevCols){for(let i=0;i<cols.length;i++)cols[i].v=V.scale(V.sub(cols[i].a,prevCols[i].a),1/Math.max(dt,1e-4));}
      prevCols=cols.map(c=>({a:c.a.slice()}));
      grab=[];
      { // 底の内側の角を(その場で)取り、外上へ一気に掛け上げる
        if(!S.cornerFrom){const R=cloths[1],L=cloths[0],kR=(NY-1)*NX+0,kL=(NY-1)*NX+(NX-1);
          S.cornerFrom=[R.pos[kR*3],R.pos[kR*3+1],R.pos[kR*3+2]];S.cornerFromL=[L.pos[kL*3],L.pos[kL*3+1],L.pos[kL*3+2]];}
        const w=sm(T_B0-0.10,T_B0,tt);
        const lift=1-Math.pow(1-clamp((tt-T_B0)/(T_B1-T_B0),0,1),2.4);
        const tg=V.lerp(S.cornerFrom,CORNER_T,lift);tg[2]-=0.10*Math.sin(Math.PI*lift);
        const tl=V.lerp(S.cornerFromL,[-CORNER_T[0],CORNER_T[1],CORNER_T[2]],lift);tl[2]-=0.10*Math.sin(Math.PI*lift);
        grab.push({rows:[HEM_Y-0.01,HEM_Y+0.08],cy:HEM_Y,ncol:3,comp:1-0.7*lift,k:0.5*w,R:tg,L:tl});}
      if(tt>T_END){S.st='idle';canvas.style.display='none';prevCols=null;const h=S.hooks;S.hooks=null;if(h.onDolly)h.onDolly(1,0);if(h.onDone)h.onDone();return;}}
    if(S.st!=='pass')prevCols=null;
    // ---- 物理 ----
    if(S.st==='drop'){for(const c of cloths)c.normals();}
    else if(S.st==='hold'){ /* 静止 */ }
    else{const SUB=12,h=dt/SUB;
      const rodFrom=S.rodPrev==null?S.rodOff:S.rodPrev;
      for(let s=0;s<SUB;s++){env.rodOff=lerp(rodFrom,S.rodOff,(s+1)/SUB);for(const c of cloths)c.integrate(h,env);
        if(grab)for(const g of grab){if(g.k<=0)continue;
          for(const [c,tg,dir] of [[cloths[1],g.R,1],[cloths[0],g.L,-1]]){
          for(let j=1;j<NY;j++){const y=c.rest[(j*NX+1)*3+1];if(y<g.rows[0]||y>g.rows[1])continue;
            for(let q=0;q<g.ncol;q++){const i=dir>0?q:(NX-1-q);const k=j*NX+i;const kk=g.k*(q===0?1:(q===1?0.45:0.2));
              const t=[tg[0]+dir*q*0.022, tg[1]+(y-g.cy)*g.comp, tg[2]];
              for(let d=0;d<3;d++){const dp=(t[d]-c.pos[k*3+d])*kk;c.pos[k*3+d]+=dp;c.prev[k*3+d]+=dp*0.8;}}}}}
        for(const c of cloths){c.solve(h);c.solve(h,0,c.nStruct);}
        const L=cloths[0],R=cloths[1];for(const [a,b] of stitch){const wa=L.w[a],wb=R.w[b],ws=wa+wb;if(ws===0)continue;
          const dx=L.pos[a*3]-R.pos[b*3],dy=L.pos[a*3+1]-R.pos[b*3+1],dz=L.pos[a*3+2]-R.pos[b*3+2];const d=Math.hypot(dx,dy,dz);if(d<1e-7)continue;
          const C=d-STITCH_L;const s2=(-C/ws)/d;L.pos[a*3]+=dx*s2*wa;L.pos[a*3+1]+=dy*s2*wa;L.pos[a*3+2]+=dz*s2*wa;R.pos[b*3]-=dx*s2*wb;R.pos[b*3+1]-=dy*s2*wb;R.pos[b*3+2]-=dz*s2*wb;}
        if(cols.length)for(const c of cloths)c.collide(cols,h);
        if(portrait){ const dl=SEAM<0?0:-SEAM/2, dr=SEAM<0?SEAM:SEAM/2; for(const c of cloths){ const p=c.pos, sg=c.side; for(let k=0;k<c.n;k++){ const x=p[k*3]; if(sg<0){ if(x>dl) p[k*3]=dl; } else if(x<dr) p[k*3]=dr; } } }   // 竖屏:二幅の間に見えない仕切り(どちらの内縁も、掛けた時の位置より内へは入らない)
        for(const c of cloths)c.finish(h);}
      S.rodPrev=S.rodOff;
      const kSm=(S.st==='pass')?0.65:0.30;for(const c of cloths)c.damp(kSm,0.6);
      for(const c of cloths)c.normals();}
    // ---- 描画 ----
    resize();const w=canvas.width,hh=canvas.height;
    gl.viewport(0,0,w,hh);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    const cam=S.cam;const asp=w/hh;
    const fovy=Math.min(fovMax, 2*Math.atan(halfW/(asp*camZ)));   // 横長画面では幅 ±0.60m に収める(布の外が見えない)。竖屏は ±0.355m(二幅がちょうど収まる)
    const VP=M4.mul(M4.persp(fovy,asp,0.02,20),M4.look(cam,[cam[0],cam[1],cam[2]-1],[0,1,0]));
    const Lg=lightNow();
    gl.enable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.disable(gl.BLEND);
    gl.useProgram(PS.p);gl.uniformMatrix4fv(PS.U.uVP,false,VP);gl.uniform3fv(PS.U.uCam,cam);gl.uniform1f(PS.U.uOffY,S.rodOff);gl.uniform1f(PS.U.uOffZ,S.rodOff/DROP_H*DROP_Z);gl.uniform3fv(PS.U.uAmb,Lg.amb);gl.uniform3fv(PS.U.uKey,Lg.key);gl.uniform3fv(PS.U.uKdir,Lg.kdir);
    const drawSolid=(v,col,rimK)=>{gl.uniform3fv(PS.U.uCol,col);gl.uniform1f(PS.U.uRimK,rimK);gl.bindVertexArray(v.vao);gl.drawElements(gl.TRIANGLES,v.n,v.u32?gl.UNSIGNED_INT:gl.UNSIGNED_SHORT,0);};
    drawSolid(rodV,[0.28,0.19,0.12],0.6);drawSolid(loopV,[0.16,0.20,0.30],0.4);
    gl.useProgram(PC.p);gl.uniformMatrix4fv(PC.U.uVP,false,VP);gl.uniform3fv(PC.U.uCam,cam);
    gl.uniform3fv(PC.U.uAmb,Lg.amb);gl.uniform3fv(PC.U.uKey,Lg.key);gl.uniform3fv(PC.U.uKdir,Lg.kdir);gl.uniform3fv(PC.U.uBack,Lg.back);gl.uniform3fv(PC.U.uBdir,Lg.bdir);
    gl.uniform3fv(PC.U.uLamp,Lg.lamp);gl.uniform3fv(PC.U.uSheen,Lg.sheen);gl.uniform1f(PC.U.uBint,Lg.bint);gl.uniform1f(PC.U.uLampI,Lg.lampI);gl.uniform1f(PC.U.uSlat,Lg.slat);gl.uniform1f(PC.U.uOpen,Lg.open);gl.uniform1f(PC.U.uVig,Lg.vig);gl.uniform1f(PC.U.uT,now/1000);gl.uniform2f(PC.U.uRes,w,hh);
    gl.uniform1i(PC.U.uTex,0);gl.activeTexture(gl.TEXTURE0);
    for(let i=0;i<2;i++){const c=cloths[i],v=vaos[i];
      gl.bindBuffer(gl.ARRAY_BUFFER,v.bp);gl.bufferSubData(gl.ARRAY_BUFFER,0,c.pos);gl.bindBuffer(gl.ARRAY_BUFFER,v.bn);gl.bufferSubData(gl.ARRAY_BUFFER,0,c.nor);gl.bindBuffer(gl.ARRAY_BUFFER,v.ba);gl.bufferSubData(gl.ARRAY_BUFFER,0,c.ao);
      gl.bindTexture(gl.TEXTURE_2D,v.tex);gl.uniform1f(PC.U.uRim,0);gl.bindVertexArray(v.vao);gl.drawElements(gl.TRIANGLES,v.n,gl.UNSIGNED_SHORT,0);
      updateRim(c,rims[i]);gl.uniform1f(PC.U.uRim,1);gl.bindVertexArray(rims[i].vao);gl.drawElements(gl.TRIANGLES,rims[i].n,gl.UNSIGNED_SHORT,0);}
    // レンズ接触:視点に最も近い粒子までの距離で藍色に暗転
    let dmin=9;for(const c of cloths){const p=c.pos;for(let k=0;k<c.n;k++){const dx=p[k*3]-cam[0],dy=p[k*3+1]-cam[1],dz=p[k*3+2]-cam[2];const d=dx*dx+dy*dy+dz*dz;if(d<dmin)dmin=d;}}
    dmin=Math.sqrt(dmin);const ca=(1-sm(0.02,0.12,dmin))*0.55;
    if(ca>0.002){gl.disable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.useProgram(PO.p);gl.uniform3f(PO.U.uCol,0.06,0.08,0.13);gl.uniform1f(PO.U.uA,ca);gl.bindVertexArray(ovVAO);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);}
    gl.bindVertexArray(null);
  }
  function play({from='明',to='夕映',onStart,onClosed,onDolly,onDone}={},now=performance.now()){
    if(S.st!=='idle') return false;
    S.from=from;S.to=to;S.hooks={onClosed,onDolly,onDone};
    if(onStart){ try{ onStart(); }catch(e){ console.error(e); } }                 // 押した瞬間:裏で読み込みを始めてよい
    S.st='drop';S.t0=now;last=now;S.lightT=0;S.cam=CAM0.slice();S.tt=0;S.th=0;S.lightAcc=0;
    S.rodOff=DROP_H;S.rodPrev=DROP_H;S.closed=false;S.ready=false;S.readyFrames=0;S.cornerFrom=null;S.cornerFromL=null;prevCols=null;
    for(const c of cloths){c.reset(DROP_H);c.normals();}
    canvas.style.display='block';
    resize();gl.viewport(0,0,canvas.width,canvas.height);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    return true;
  }
  return { play, step, get active(){return S.st!=='idle';}, get state(){return S.st;}, cloths, S };
}
