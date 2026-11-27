(function (root) {
  function project(point, camera) {
    const cy=Math.cos(camera.yaw||0),sy=Math.sin(camera.yaw||0),cp=Math.cos(camera.pitch||0),sp=Math.sin(camera.pitch||0);
    const x=point.x*cy+(point.z||0)*sy,z=-point.x*sy+(point.z||0)*cy;
    const y=point.y*cp-z*sp,depth=point.y*sp+z*cp;
    const distance=camera.distance||2000,perspective=distance/Math.max(distance*.2,distance+depth);
    return {x:camera.x+x*camera.k*perspective,y:camera.y+y*camera.k*perspective,depth,scale:camera.k*perspective,perspective};
  }
  function dragDelta(dx,dy,camera,perspective=1) {
    const x=dx/(camera.k*perspective),y=dy/(camera.k*perspective);
    const cy=Math.cos(camera.yaw||0),sy=Math.sin(camera.yaw||0),cp=Math.cos(camera.pitch||0),sp=Math.sin(camera.pitch||0);
    const z=-y*sp;
    return {x:x*cy-z*sy,y:y*cp,z:x*sy+z*cy};
  }
  function labelLayout(candidates, width, height, measure, maxLabels=45) {
    const placed=[];
    for(const item of candidates) {
      if(placed.length>=maxLabels)break;
      const w=measure(item.text,item.fontSize)+8,h=item.fontSize+8,r=item.radius||4;
      const offsets=[[item.x-w/2,item.y+r+4],[item.x+r+5,item.y-h/2],[item.x-w/2,item.y-r-h-4],[item.x-r-w-5,item.y-h/2]];
      for(const [x,y] of offsets) {
        if(x<8||y<72||x+w>width-8||y+h>height-48)continue;
        if(placed.some(p=>x<p.x+p.w+4&&x+w+4>p.x&&y<p.y+p.h+3&&y+h+3>p.y))continue;
        placed.push({...item,x,y,w,h});break;
      }
    }
    return placed;
  }
  const api={project,dragDelta,labelLayout};root.ReadingGraphSpace=api;
  if(typeof module!=='undefined')module.exports=api;
})(typeof window==='undefined'?globalThis:window);
