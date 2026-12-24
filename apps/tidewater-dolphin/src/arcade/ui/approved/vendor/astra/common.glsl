precision highp float;
precision highp sampler2D;
uniform sampler2D uSrc;
uniform sampler2D uSoft;
out vec4 frag;
const vec2 res=vec2(1535.,1024.);
// Artboard units and framebuffer pixels are deliberately independent.
// uSpan is the extent of the viewport in artboard units, including margins.
uniform vec2 uSpan;
uniform vec2 uSize;
uniform sampler2D uParams;
uniform int uLayers;
vec2 pixel(){
 vec2 p=vec2(gl_FragCoord.x,uSize.y-gl_FragCoord.y);
 return p*(uSpan/uSize)-.5*(uSpan-res);
}
vec2 uv(vec2 p){
 if(all(equal(uSpan,res)))return vec2(p.x,res.y-p.y)/res;
 return .5+(p-.5*res)*vec2(1.,-1.)/uSpan;
}
// Material table headers store the first index after the last parameter.
// Loop bounds are fetched at runtime so ANGLE cannot flatten the chains.
vec4 param(int i){return texelFetch(uParams,ivec2(i&255,i>>8),0);}
int last(int row){return int(param(row).x);}
#ifdef MEDIA
// Apply the cover mapping directly during the first horizontal blur and
// first glass pass. The source is uploaded once for both.
uniform vec2 uCrop;
vec3 scene(vec2 p){
 vec4 t=texture(uSrc,(uv(p)-.5)*uCrop+.5);
 return t.rgb*t.a;
}
#else
vec3 scene(vec2 p){return texture(uSrc,uv(p)).rgb;}
#endif
vec3 soft(vec2 p){return texture(uSoft,uv(p)).rgb;}
float sq(float x){return x*x;}
float gauss(float x,float spread){return exp(-.5*sq(x/spread));}
float glow(vec2 p,vec2 center,vec2 radius){
 vec2 d=(p-center)/radius;
 return exp(-.5*dot(d,d));
}
float band(float t,float center,float width){return gauss(t-center,width);}
float ramp(float a,float b,float t){return smoothstep(0.,1.,(t-a)/(b-a));}
float rr(vec2 p,vec4 rect,float r){
 vec2 d=abs(p-(rect.xy+rect.zw)*.5)-(rect.zw-rect.xy)*.5+r;
 return length(max(d,0.))+min(0.,max(d.x,d.y))-r;
}
float cover(float dist){return ramp(.71,-.71,dist);}
vec2 normalAt(vec2 p,vec4 rect,float r){
 vec2 d=p-clamp(p,rect.xy+r,rect.zw-r);
 return d/max(length(d),.0001);
}
vec3 shine(vec3 color,float a){return mix(color,vec3(1.),clamp(a,0.,1.));}
vec3 ink(vec3 color,float a){return mix(color,vec3(.005,.125,.29),clamp(a,0.,1.));}
float noise2(vec2 p){
 vec3 v=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
 v+=dot(v,v.yzx+33.33);
 return fract((v.x+v.y)*v.z)-.5;
}
float grainAt(vec2 p){
 return noise2(p)*1.34+noise2(floor(p*.5))*.82+noise2(floor(p*.25))*.54;
}
float fog(vec2 p) {
 vec2 i=floor(p),f=fract(p);
 f=f*f*(3.-2.*f);
 return mix(mix(noise2(i),noise2(i+vec2(1.,0.)),f.x),
            mix(noise2(i+vec2(0.,1.)),noise2(i+vec2(1.,1.)),f.x),f.y);
}
float vapor(vec2 p){
 return 1.48*fog(p/19.)+.92*fog(p/9.4)+.68*fog(p/4.2)+.23*fog(p/2.6);
}

// Gradients and reflection strengths calibrated with tools/lighting.py.
float reflection(vec2 p,vec2 c,vec2 w,float skew){
  vec2 q=p-c;q.y-=q.x*skew;q/=w;
  return exp(-.5*dot(q,q));
}

vec3 lights(vec3 c,vec2 p,int row){
 int end=last(row);
 for(int i=row+1;i<end;i+=2){
   vec4 a=param(i),b=param(i+1);
   vec2 v=p-a.xy;
   v.y-=v.x*b.x;
   v*=a.zw;
   c+=b.yzw*exp(-.5*dot(v,v));
 }
 return c;
}
// Slightly different polishing radii at each corner, clockwise across rows.
float roundCorner(vec2 p,vec4 b,vec4 r){
 vec2 halfPlane=step((b.xy+b.zw)*.5,p);
 return mix(mix(r.x,r.y,halfPlane.x),mix(r.z,r.w,halfPlane.x),halfPlane.y);
}
