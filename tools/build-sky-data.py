import numpy as np, csv, base64, io, json
from astropy.io import fits
from astropy_healpix import HEALPix
from astropy.coordinates import Galactic, ICRS, SkyCoord
import astropy.units as u
from scipy.ndimage import gaussian_filter, maximum_filter
from PIL import Image
D='/root/w/dl/' if __import__('os').path.exists('/root/w/dl') else __import__('os').path.expanduser('~/w/dl/')
cnt=fits.open(D+'gaia.fits')[1].data['T'].astype(float)
W,H=3072,1536
l=180-(np.arange(W)+.5)*360/W; b=90-(np.arange(H)+.5)*180/H
L,B=np.meshgrid(l,b)
hp=HEALPix(nside=256,order='nested',frame=ICRS())
img=np.zeros((H,W))
for i in range(0,H,128):
    c=SkyCoord(L[i:i+128]*u.deg,B[i:i+128]*u.deg,frame='galactic')
    img[i:i+128]=hp.interpolate_bilinear_skycoord(c,cnt)
g=lambda a,s:gaussian_filter(a,s,mode=('nearest','wrap'))
s1=g(img,1.5); s3=g(img,6)
k=np.clip((s3-250)/1500,0,1); a=img*k+s3*(1-k)
# correct the pole stretch: extra horizontal smoothing at high latitudes is already covered by s3
bad=(L>152)&(L<162)&(B>2)&(B<9)          # two mis-counted tiles in the source map
lo=g(np.where(bad,0,img),14)/np.clip(g(np.where(bad,0.,1.),14),.02,None)
m=g(bad.astype(float),4); a=a*(1-m)+lo*m
I=a*a/(a+260)/30000; I=I/(1+.55*I)*1.25
env=g(maximum_filter(g(a,3),size=(61,121),mode=('nearest','wrap')),24)
ext=np.clip(np.log(env/np.clip(a,50,None)),0,3.2)*np.exp(-(B/22)**2)
cen=np.exp(-(L/38)**2-(B/16)**2)
warm=np.array([1.0,.80,.57]);cool=np.array([.70,.84,1.0])
col=cool+(warm-cool)*(0.35+.65*cen)[...,None]
col=col*np.exp(-np.clip(ext-.3,0,2)[...,None]*np.array([0,.16,.36]))
rgb=(I**.92)[...,None]*col
# emission nebulae at their real galactic positions: l,b,radius(deg),strength
neb=[(209,-19.4,1.0,.5),(287.6,-.6,1.4,.7),(6,-1.2,.8,.7),(17,.8,.6,.5),(15.1,-.7,.5,.5),(206.4,-2,1.1,.32),(85,-.6,1.7,.4),(160.4,-12.5,1.6,.18),(134.8,.9,1.2,.35),(137.6,1.1,1.1,.3),(279.5,-31.7,.5,.5),(353.1,.7,.9,.4),(351.2,.7,.7,.4),(78,2,3.2,.16),(99.3,3.7,1.4,.24),(118,5,1.1,.16),(289,-.8,.5,.4),(305,0,1.2,.25),(196,-9,3,.05),(273,-1,2.2,.12)]
rng=np.random.default_rng(4)
nz=sum(g(rng.normal(size=(H,W)),s)*s*w for s,w in((2,.6),(5,.9),(11,1.2)));nz/=nz.std()
for nl,nb,r,s in neb:
    dl=(L-nl+180)%360-180
    d=np.hypot(dl*np.cos(np.radians(B)),B-nb)/r
    e=np.exp(-d**2*1.3)*np.clip(.65+.45*nz,0,2)*s*.55
    rgb+=e[...,None]*np.array([1,.27,.36])
print('I',np.percentile(rgb,[1,50,90,99,99.9,100]))
out=np.clip(rgb/1.3,0,1)**(1/2.2)
out=(out*255+rng.random(out.shape)).clip(0,255).astype(np.uint8)
im=Image.fromarray(out);im.save('/tmp/mw.jpg',quality=86,subsampling=0);im.resize((1536,768)).save('/tmp/mw_s.png')
R=[r for r in csv.DictReader(open(D+'h2')) if r['proper']!='Sol' and r['mag'] and float(r['mag'])<14]
R.sort(key=lambda r:float(r['mag']))
c=SkyCoord([float(r['ra'])*15 for r in R]*u.deg,[float(r['dec']) for r in R]*u.deg,frame='icrs').galactic
v=np.stack([np.cos(c.b)*np.cos(c.l),np.cos(c.b)*np.sin(c.l),np.sin(c.b)],1).astype(float)
v/=np.abs(v).sum(1,keepdims=True);x,y,z=v.T
sg=lambda t:np.where(t>=0,1,-1)
ox=np.where(z>=0,x,(1-abs(y))*sg(x));oy=np.where(z>=0,y,(1-abs(x))*sg(y))
rec=np.zeros(len(R),dtype=[('x','<u2'),('y','<u2'),('m','u1'),('c','u1')])
rec['x']=np.round((ox*.5+.5)*65535);rec['y']=np.round((oy*.5+.5)*65535)
rec['m']=np.clip(np.round((np.array([float(r['mag']) for r in R])+2)*16),0,255)
rec['c']=np.clip(np.round((np.array([float(r['ci']) if r['ci'] else .6 for r in R])+.4)/2.4*255),0,255)
print(len(R),[ (r['proper'],r['mag']) for r in R[:4]])
open('/root/w/site/sky-data.js' if D.startswith('/root') else __import__('os').path.expanduser('~/w/site/sky-data.js'),'w').write(
 '// Generated sky data. stars: HYG 4.1, 6 bytes a star (octahedral x,y u16, (mag+2)*16 u8, colour index u8), galactic frame.\n// milky: Gaia DR3 source counts as an equirectangular JPEG, galactic frame, gamma 2.2.\nwindow.SKY={stars:"'+base64.b64encode(rec.tobytes()).decode()+'",\nmilky:"data:image/jpeg;base64,'+base64.b64encode(open('/tmp/mw.jpg','rb').read()).decode()+'"};\n')
