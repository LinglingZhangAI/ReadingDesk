(function(root){
  function matchesTime(timestamp,range,now=Date.now()){
    if(range==='all')return true;
    const value=Number(timestamp);
    if(!Number.isFinite(value)||value<=0)return false;
    const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(now));
    const midnight=Date.parse(day+'T00:00:00+08:00')/1000;
    if(/^\d{4}-\d{2}-\d{2}$/.test(range)){const start=Date.parse(range+'T00:00:00+08:00')/1000;return value>=start&&value<start+86400&&value<=now/1000;}
    const starts={today:midnight,week:midnight-6*86400,month:midnight-29*86400,thismonth:Date.parse(day.slice(0,7)+'-01T00:00:00+08:00')/1000,year:Date.parse(day.slice(0,4)+'-01-01T00:00:00+08:00')/1000};
    return value>=(starts[range]??0)&&value<=now/1000;
  }
  root.ReadingFilters={matchesTime};
  if(typeof module!=='undefined')module.exports={matchesTime};
})(typeof window==='undefined'?globalThis:window);
