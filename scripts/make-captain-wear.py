"""把指揮官立繪拆成可換色、可換頭飾的圖層。

輸入：public/assets/captains/ 的 24 張立繪，以及 Codex 依參考圖加上頭飾的原稿
      work/outfit/raw/<角色>-<頭飾>.png（洋紅底，不進公開倉庫）。
輸出：public/assets/captains/wear/
      <角色>-<階>-cloth.webp  衣服的灰階明暗，遊戲中乘上衣色
      <角色>-<階>-body.webp   去掉頭部的身體（上方多 PAD 像素）
      <角色>-<階>-<頭飾>.webp 戴好頭飾的頭部，已對位並縮放到該階
執行：python scripts/make-captain-wear.py
"""
import colorsys
import os
from collections import deque

import numpy as np
from PIL import Image

fam={'tabby':'r','dog':'r','white':'g','shiba':'g','black':'b','corgi':'b'}
MODELS=['tabby','white','black','shiba','dog','corgi']
def classify(d,s,v,t):
    lo=.2 if t==3 else .28
    if -18<=d<=17 and s>.42 and v>lo+.02: return 'r'
    if 62<=d<=185 and s>.09 and lo-.04<v<.75: return 'g'
    if 200<=d<=285 and s>.13 and v>(.22 if t==3 else .25): return 'b'
def load(m,t): return Image.open(f'public/assets/captains/{m}-{t}.webp').convert('RGBA')
def cloth(m,t):
    im=load(m,t);px=im.load();C={}
    for y in range(78,206):
        for x in range(192):
            r,g,b,a=px[x,y]
            if a<128: continue
            h,s,v=colorsys.rgb_to_hsv(r/255,g/255,b/255);d=(h*360+20)%360-20
            k=classify(d,s,v,t)
            if k: C[x,y]=(k,d,s,v)
    seen=set();keep={};G={}
    F=fam[m]
    for p in C:
        if p in seen: continue
        st=[p];seen.add(p);c=[]
        while st:
            q=st.pop();c.append(q);x,y=q
            for n in((x+1,y),(x-1,y),(x,y+1),(x,y-1)):
                if n in C and n not in seen and C[n][0]==C[p][0]: seen.add(n);st.append(n)
        if len(c)<4: continue
        md=lambda i:sorted(C[q][i] for q in c)[len(c)//2]
        k=C[p][0];h,s,v=md(1),md(2),md(3)
        x0=min(q[0] for q in c);x1=max(q[0] for q in c);y0=min(q[1] for q in c);y1=max(q[1] for q in c)
        ok=k==F
        if F=='r' and ok:
            if t==0: ok=h>=7 or len(c)<40 and not(98<=x0 and x1<=145 and y0>=122)
            if t==1: ok=y0>=97 and 6.8<=h<12.5 and not(108<=x0 and x1<=133 and y0>=136)
            if t==2: ok=True
            if t==3: ok=x0>=74 and not(v>.57 and x1-x0<=13 and 145<=y0<=160)
        if t==2 and k=='r': ok=not(x0>=98 and y0>=128) and not(y0>=137 and y1<=153)
        if F=='g' and t==3 and 125<=x0 and x1<=150 and 125<=y0 and y1<=152 and s>.28: ok=False # 玉扣
        if y1<90: ok=False
        if ok:
            for q in c: keep[q]=C[q][3];G[q]=k
        elif m=='tabby' and t==3:
            for q in c:
                if q[0]>=100 and 100<=q[1]<=124: keep[q]=C[q][3];G[q]=k
    # 填小洞
    for _ in range(2):
        add={}
        for (x,y) in list(keep):
            for n in((x+1,y),(x-1,y),(x,y+1),(x,y-1)):
                if n in keep or n in add: continue
                if sum((n[0]+i,n[1]+j) in keep for i,j in((1,0),(-1,0),(0,1),(0,-1)))>=3:
                    r,g,b,a=px[n]
                    if a>128: add[n]=max(r,g,b)/255
        keep.update(add)
    R={k:np.percentile([keep[q] for q in keep if G.get(q)==k],85) for k in set(G.values())};R0=max(R.values())
    out=Image.new('RGBA',im.size);o=out.load()
    for q,v in keep.items():
        g=int(255*min(1,(v/R.get(G.get(q),R0))**1.1*.95)); o[q]=(g,g,g,255)
    return out
def tint(c,hexv):
    a=np.array(c).astype(float);rgb=[int(hexv[i:i+2],16)/255 for i in(1,3,5)]
    for i in range(3): a[...,i]*=rgb[i]
    return Image.fromarray(a.astype('uint8'))
PAD=24; W,H=192,208+PAD
REF={'tabby':0,'white':0,'black':2,'shiba':2,'dog':0,'corgi':0}
CUT={'tabby':83,'white':84,'black':87,'shiba':90,'dog':84,'corgi':90}   # 參考圖的頸線
SEED={'tabby':(105,62),'white':(110,66),'black':(100,62),'shiba':(105,75),'dog':(108,62),'corgi':(100,72)}
HATS=['hat','scarf','flower','scholar']
def keyed(p,scale=1.0):
    a=np.array(Image.open(p).convert('RGB')).astype(int)
    bg=np.minimum(a[...,0],a[...,2])-a[...,1]>90
    i=Image.fromarray(np.dstack([a,np.where(bg,0,255)]).astype('uint8'),'RGBA')
    w,h=round(192*scale),round(256*scale)
    i=i.convert('RGBa').resize((w,h),Image.BOX).convert('RGBA');a=np.array(i)
    a[...,3]=np.where(a[...,3]>127,255,0)
    # 去掉洋紅滲色
    m=(np.minimum(a[...,0],a[...,2]).astype(int)-a[...,1]>55)&(a[...,3]>0); a[m,:3]=(52,28,26)
    a[a[...,3]==0]=0
    return a   # 座標 y 比原圖多 48*scale
def comp(mask,seed):
    out=np.zeros_like(mask);h,w=mask.shape
    if not mask[seed[1],seed[0]]:
        ys,xs=np.nonzero(mask);k=np.argmin((ys-seed[1])**2+(xs-seed[0])**2);seed=(xs[k],ys[k])
    q=deque([seed]);out[seed[1],seed[0]]=1
    while q:
        x,y=q.popleft()
        for a,b in((x+1,y),(x-1,y),(x,y+1),(x,y-1)):
            if 0<=a<w and 0<=b<h and mask[b,a] and not out[b,a]: out[b,a]=1;q.append((a,b))
    return out.astype(bool)
def dil(m,n):
    for _ in range(n):
        z=m.copy();z[1:]|=m[:-1];z[:-1]|=m[1:];z[:,1:]|=m[:,:-1];z[:,:-1]|=m[:,1:];m=z
    return m
def headmask(a,cut,seed,jaw):
    """cut 以上、與臉相連的部分；下顎高度以下只收臉和外框，避免帶到肩膀。"""
    op=a[...,3]>127; v=a[...,:3].max(2)
    top=op.copy();top[cut:]=0
    big=comp(top,seed)
    lo=big.copy()
    light=big&(v>58)
    face=light.copy();face[jaw:]=0
    while 1:   # 從下顎線往下延伸，被外框隔開的肩膀不會進來
        n=dil(face,1)&light
        if (n==face).all(): break
        face=n
    k=(cut-jaw)/16;nk=np.zeros_like(big);nk[:,round(seed[0]-22*k):round(seed[0]+34*k)]=1
    big[jaw:]&=(dil(face,3)|nk)[jaw:]
    return big
def fit(e,m,t):
    """edit 圖（含 48 上緣）縮放平移到第 t 階原圖。"""
    o=np.array(load(m,t)).astype(int)
    best=None
    sx,sy=SEED[m];x0,x1,y0,y1=sx-28,sx+42,sy-8,CUT[m]-6
    for s in ([1.0] if t<3 else [.8,.82,.84,.86,.88,.9,.92,.94,.96]):
        E=keyed(e,s).astype(int)
        X0,X1,Y0,Y1=[round(q*s) for q in(x0,x1,y0+48,y1+48)]
        A=E[Y0:Y1,X0:X1]
        for dx in range(-8,40):
            for dy in range(-60,10):
                yy=Y0+dy;xx=X0+dx
                if yy<0 or xx+X1-X0>192: continue
                B=o[yy:yy+Y1-Y0,xx:xx+X1-X0]
                if B.shape!=A.shape: continue
                r=np.abs(A-B).mean()
                if best is None or r<best[0]: best=(r,s,dx,dy)
    return best
def build(m,k):
    e=f'work/outfit/raw/{m}-{k}.png';out=[]
    for t in range(4):
        r,s,dx,dy=fit(e,m,t)
        # 頸線以斗笠版的對位為準；其他頭飾的原稿若整體偏移，切線跟著移，才不會露出斷縫
        _,hs,hx,hy=fit(f'work/outfit/raw/{m}-hat.png',m,t)
        c=round((CUT[m]+48)*hs)+hy;cut=c-dy+1
        sd=(round(SEED[m][0]*hs)+hx,round((SEED[m][1]+48)*hs)+hy);seed=(sd[0]-dx,sd[1]-dy)
        a=keyed(e,s)
        hm=headmask(a,cut,seed,cut-round(16*s))
        a[~hm]=0
        L=Image.new('RGBA',(W,H));L.paste(Image.fromarray(a),(dx,dy+PAD),Image.fromarray(a))
        if t==0 or t==3: print(m,k,t,round(r,1),s,dx,dy,L.getbbox())
        # 原圖去頭
        o=np.array(load(m,t));
        om=headmask(o,c,sd,c-round(16*s)); 
        if m in('black','shiba') and t<2: om|=band(o,c,c+3 if m=='black' else c-1)
        om|=dil(om,3)&(o[...,3]<235)
        o[om]=0;B=Image.new('RGBA',(W,H));B.paste(Image.fromarray(o),(0,PAD))
        out.append((L,B))
    return out
def band(o,c,left):
    z=np.zeros(o.shape[:2],bool); z[:c-18]=o[:c-18,:,3]>0; z[:,158:]=0; z[:left,:62]=o[:left,:62,3]>0; return z
def clean(img,limit):
    """去頭後殘留在頸線以上的零星像素。"""
    a=np.array(img);op=a[...,3]>120;seen=np.zeros_like(op)
    for y,x in zip(*np.nonzero(op)):
        if seen[y,x] or y>limit: continue
        c=comp(op,(x,y));seen|=c
        if c.sum()<80: a[c]=0
    faint=(a[...,3]>0)&~dil(a[...,3]>120,1);faint[limit:]=False
    a[faint]=0
    return Image.fromarray(a)
if __name__=='__main__':
    out='public/assets/captains/wear';os.makedirs(out,exist_ok=True)
    save=lambda i,n:i.save(f'{out}/{n}.webp',lossless=True,method=6)
    for m in MODELS:
        for t in range(4): save(cloth(m,t),f'{m}-{t}-cloth')
        for k in HATS:
            for t,(L,B) in enumerate(build(m,k)):
                top=L.getbbox()[1]
                if top<1: print('頭飾超出上緣',m,k,t)
                save(clean(L,H),f'{m}-{t}-{k}')
                if k=='hat': save(clean(B,CUT[m]+PAD+4),f'{m}-{t}-body')
