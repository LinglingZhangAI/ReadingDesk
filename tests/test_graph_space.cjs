const test=require('node:test');
const assert=require('node:assert/strict');
const space=require('../static/graph-space.js');
const camera={x:400,y:250,k:1.9,yaw:0,pitch:0,distance:2000};

test('near and far nodes occupy different projected positions and scales',()=>{
  const near=space.project({x:200,y:50,z:-500},camera),far=space.project({x:200,y:50,z:500},camera);
  assert.ok(near.scale>far.scale);
  assert.ok(near.x>far.x);
  assert.ok(near.depth<far.depth);
});
test('rotation changes both position and front-to-back order',()=>{
  const point={x:300,y:0,z:0};
  const left=space.project(point,{...camera,yaw:Math.PI/3});
  const right=space.project(point,{...camera,yaw:-Math.PI/3});
  assert.ok(left.depth<0&&right.depth>0);
  assert.notEqual(left.x,right.x);
});
test('dragging follows the screen plane under rotation',()=>{
  const c={...camera,yaw:.8,pitch:.3},point={x:100,y:70,z:-200};
  const before=space.project(point,c),delta=space.dragDelta(30,-18,c,before.perspective);
  const after=space.project({x:point.x+delta.x,y:point.y+delta.y,z:point.z+delta.z},c);
  assert.ok(Math.abs(after.x-before.x-30)<1e-8);
  assert.ok(Math.abs(after.y-before.y+18)<1e-8);
});
test('dense labels at 190 percent zoom never overlap or cross canvas bounds',()=>{
  const candidates=Array.from({length:800},(_,i)=>({id:i,text:'密集书籍标题'+i,fontSize:11,x:40+(i%30)*18,y:80+Math.floor(i/30)*13,radius:5}));
  const labels=space.labelLayout(candidates,634,386,(text,size)=>text.length*size,35);
  assert.ok(labels.length>3&&labels.length<=35);
  for(const [i,a] of labels.entries()){
    assert.ok(a.x>=8&&a.y>=72&&a.x+a.w<=626&&a.y+a.h<=338);
    for(const b of labels.slice(i+1))assert.ok(!(a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y));
  }
});
