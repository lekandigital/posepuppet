// Common angular basis for the lenticular controls. Each entry is a signed
// color coefficient, basis index and optional Gaussian center and width.
float angular(int mode,vec2 z,float d,float a,float rim,float lip,float contact,vec4 h){
 float u=clamp(z.x,-1.,1.),v=clamp(z.y,-1.,1.);
 float t=max(0.,-v),b=max(0.,v);
 switch(mode){
  case 0:return 1.;
  case 1:return z.x;
  case 2:return z.y;
  case 3:return sq(z.y);
  case 4:return sq(z.x);
  case 5:return rim;
  case 6:return rim*t;
  case 7:return rim*b;
  case 8:return rim*u;
  case 9:return rim*u*v;
  case 10:return contact;
  case 11:return contact*t;
  case 12:return contact*b;
  case 13:return lip;
  case 14:return lip*t;
  case 15:return lip*b;
  case 16:return z.x*z.y;
  case 17:return band(z.y,h.x,h.y);
  case 18:return z.y*sq(z.y);
  case 19:return sq(sq(z.y));
  case 20:return sq(sq(z.x));
  case 21:return lip*u;
  case 22:return lip*u*v;
  case 23:return lip*u*u*t;
  case 24:return lip*u*u*b;
  case 25:return rim*u*u*t;
  case 26:return gauss(max(0.,d),h.x)*(1.-a);
  case 27:return gauss(max(0.,d),h.x)*(1.-a)*v;
  case 28:return rim*t*t*t*t;
  case 29:return lip*t*t*t*t;
  case 30:return lip*b*gauss(abs(z.x)+h.x,h.y);
  case 31:return rim*b*gauss(abs(z.x)+h.x,h.y);
  case 32:return glow(z,h.xy,h.zw);
  case 33:return lip*sq(u);
  case 34:return rim*sq(u);
  case 35:return band(d,h.x,h.y)*t*t;
  case 36:return band(d,h.x,h.y);
  case 37:return band(d,h.x,h.y)*u;
  case 38:return band(d,h.x,h.y)*v;
  case 39:return lip*b*b*b*b;
  case 40:return lip*glow(z,h.xy,h.zw);
  case 41:return rim*glow(z,h.xy,h.zw);
  case 42:return contact*glow(z,h.xy,h.zw);
  case 43:return rim*sq(u*v);
  case 44:return contact*sq(u*v);
  case 45:return lip*sq(u*v);
  case 46:return rim*sq(v)*u;
  case 47:return rim*sq(u)*v;
  case 48:return contact*u;
  case 49:return rim*sq(sq(b));
  case 50:return rim*sq(sq(t));
  case 51:return lip*sq(u)*v;
  case 52:return band(d,h.x,h.y)*sq(u);
  case 53:return gauss(max(0.,d),h.x)*(1.-a)*u;
 }
 return 0.;
}
#ifdef LIVE
// Keep the gear's directional reflections and two fine rings. Omit the
// constant body color. The negative mode separates face and edge terms.
vec2 gearLights(vec2 z,float d,float a,vec3 bands){
    float face=.145,edge=0.;
    bool outside=false;
    int end=last(T_Gear);
    for(int i=T_Gear+5;i<end;i+=2){
        vec4 k=param(i);
        if(k.w<0.)outside=true;
        if(k.w<=0.)continue;
        float f=angular(int(k.w),z,d,a,bands.x,bands.y,bands.z,param(i+1));
        float energy=headerEnergy(k.rgb)*f*(outside?1.20:1.);
        // Local glints fade at the outer rim. Negative terms describe
        // a reduction in reflected light on the face of the glass.
        if(outside && k.w==32.)energy*=ramp(1.2,-.4,d)*(energy<0.?.48:1.);
        if(outside)edge+=energy;
        else face+=energy;
    }
    return vec2(face,edge);
}
vec3 gearGlass(vec2 p,vec3 bg,vec2 center,vec2 radius,float d,float a,vec3 bands){
    vec2 q=p-center,z=q/radius;
    vec2 light=gearLights(z,d,a,bands);
    vec3 ray=headerRay(p,lensPoint(p,q,0.,radius.y,-d),-.10);
    float bright=smoothstep(.48,.91,headerBrightness(ray));
    // The white gear symbol and its small cast shadow are in the icon layer.
    float shadow=(.052+.18*bright)*glow(q,vec2(0.,.7),vec2(8.2));
    vec3 body=headerLight(ray,light.x)*(1.-shadow);
    vec3 c=mix(bg,body,a);
    float glint=.30*bands.y*glow(z,vec2(.41,-.81),vec2(.15,.16));
    glint+=.12*bands.x*max(0.,-z.y)+.055*bands.y*max(0.,-z.x);
    glint+=.085*glow(z,vec2(.02,-.84),vec2(.56,.13));
    float groove=(.065+.093*bright)*band(d,-1.22,.53)*max(0.,-z.y);
    float contact=(.037+.065*bright)*band(d,1.28,.84);
    // Fade out before the neighboring search capsule's draw region.
    vec3 lit=headerLight(c*(1.-groove-contact),light.y+glint);
    return mix(bg,lit,ramp(3.10,1.04,d));
}
#endif
vec3 inlay(vec2 p,vec3 c,vec2 center,vec2 radius,int row,bool pill){
 vec4 shape=param(row+1),curve=param(row+2),edges=param(row+3);
 center+=shape.xy;
 radius+=shape.zw;
 vec2 z=(p-center)/radius;
 float u=clamp(z.x,-1.,1.),v=clamp(z.y,-1.,1.);
 float d=pill?rr(p,vec4(center-radius,center+radius),radius.y):(length(z)-1.)*radius.y;
 d+=u*v*(curve.x+u*v*curve.y);
 if(d>curve.z)return c;
 float a=cover(d-curve.w),t=max(0.,-v);
 float rim=gauss(d,edges.x),lip=band(d,edges.y,edges.z),contact=band(d,edges.w,param(row+4).x);
#ifdef LIVE
 if(row==T_Gear)return gearGlass(p,c,center,radius,d,a,vec3(rim,lip,contact));
#endif
 vec3 color=vec3(0.);
 int end=last(row);
 for(int i=row+5;i<end;i+=2){
   vec4 k=param(i),h=param(i+1);
#ifndef LIVE
   if(k.w<0.) color=mix(c*255.,color+h.x*c,a);
#else
   if(k.w<0.) color=mix(c*255.,liveInlay(p,center,radius,d,color,row,pill),a);
#endif
   else color+=k.rgb*angular(int(k.w),z,d,a,rim,lip,contact,h);
 }
#ifndef LIVE
 if(row==T_Gear){
  color-=vec3(27.,15.,.3)*glow(p,vec2(1435.3,63.2),vec2(5.3));
  color+=vec3(21.,12.,6.)*glow(p,vec2(1435.5,62.9),vec2(1.18));
  color+=vec3(44.,28.,10.)*lip*glow(z,vec2(.41,-.81),vec2(.15,.16));
  color-=vec3(29.,15.,6.)*band(d,-1.22,.44)*t;
  color+=vec3(13.,10.,6.)*contact*glow(z,vec2(.52,-.76),vec2(.44,.33));
 }
#endif
 return clamp(color/255.,0.,1.);
}
vec3 avatar(vec2 p,vec3 c,float y,int idx){
 return inlay(p,c,vec2(0.,y),vec2(0.),idx==0?T_AvatarA:idx==1?T_AvatarB:T_AvatarC,false);
}
vec3 frostedPill(vec2 p,vec3 c,bool blue){
 return inlay(p,c,vec2(0.),vec2(0.),blue?T_Submit:T_Audience,true);
}
vec3 jewel(vec2 p,vec3 c,vec2 center,vec2 radius,int type){
 return inlay(p,c,center,radius,type==0?T_Gear:type==1?T_Dot:type==2?T_Down:T_Profile,false);
}
