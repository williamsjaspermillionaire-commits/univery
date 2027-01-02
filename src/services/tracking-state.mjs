export const RIDER_LOCATION_MAX_AGE_MS=120000;
export function deliveryPoint(value){
 const lat=value?.latitude??value?.lat,lon=value?.longitude??value?.lon;
 if([lat,lon].some(x=>(typeof x!=='number'&&typeof x!=='string')||typeof x==='string'&&!x.trim()))return null;
 const latitude=Number(lat),longitude=Number(lon);
 if(!Number.isFinite(latitude)||!Number.isFinite(longitude)||Math.abs(latitude)>90||Math.abs(longitude)>180)return null;
 return {lat:latitude,lon:longitude};
}
export function riderLocationState(row,{riderId,enabled=true,connection='connecting',now=Date.now()}={}){
 const base={visible:false,point:null,updatedAt:null,accuracy:null,connection};
 if(!enabled)return {...base,status:'inactive'};
 if(!riderId)return {...base,status:'unassigned'};
 if(!row)return {...base,status:'missing'};
 if(row.user_id!==riderId)return {...base,status:'invalid'};
 const point=deliveryPoint(row),timestamp=Date.parse(row.updated_at||'');
 if(!point||!Number.isFinite(timestamp)||timestamp-now>30000)return {...base,status:'invalid'};
 const accuracy=row.accuracy_m===null||row.accuracy_m===undefined||typeof row.accuracy_m==='boolean'||typeof row.accuracy_m==='string'&&!row.accuracy_m.trim()?null:Number(row.accuracy_m);
 const record={...base,updatedAt:timestamp,accuracy:Number.isFinite(accuracy)&&accuracy>0?accuracy:null};
 if(row.availability!=='available')return {...record,status:'not_sharing'};
 if(now-timestamp>RIDER_LOCATION_MAX_AGE_MS)return {...record,status:'stale'};
 return {...record,status:'recent',point,visible:connection==='connected'};
}
export function describeRiderLocation(state){
 const last=state.updatedAt!==null?'Last device update '+new Date(state.updatedAt).toLocaleString('en-NG',{timeZone:'Africa/Lagos',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',timeZoneName:'short'})+'. ':'';
 const accuracy=state.accuracy!==null?'Device-reported accuracy ±'+Math.ceil(state.accuracy)+' m. ':'';
 if(state.status==='inactive')return {title:'Rider location is not shown for this order',detail:'Live location is only available during an active paid delivery.'};
 if(state.status==='unassigned')return {title:'Waiting for rider assignment',detail:'The order status above remains the source for fulfilment progress.'};
 if(['offline','disconnected','error'].includes(state.connection))return {title:'Location updates interrupted',detail:last+'The rider pin is hidden until a recent update and connection are available. This does not confirm a delivery delay.'};
 const titles={recent:state.visible?'Rider shared a recent location':'Reconnecting to location updates',missing:'No rider location shared yet',not_sharing:'Rider location sharing is off',stale:'Rider location is out of date',invalid:'Rider location could not be verified'};
 return {title:titles[state.status]||'Location unavailable',detail:last+accuracy+(state.visible?'This is a device-shared position, not continuous tracking or a guaranteed arrival time.':'The rider pin is hidden. Use order progress or contact support for a delivery update.')};
}
export function createRiderLocationMonitor({riderId,enabled=true,onChange=()=>{},now=()=>Date.now(),setTimer=setTimeout,clearTimer=clearTimeout}={}){
 let row=null,connection='connecting',timer=null,disposed=false;
 function publish(){
  if(disposed)return;
  if(timer!==null){clearTimer(timer);timer=null;}
  const state=riderLocationState(row,{riderId,enabled,connection,now:now()});
  onChange(state);
  if(state.status==='recent')timer=setTimer(()=>{timer=null;publish();},Math.max(1,state.updatedAt+RIDER_LOCATION_MAX_AGE_MS+1-now()));
  return state;
 }
 return {update(value){if(row&&value&&row.user_id===riderId&&value.user_id===riderId&&Date.parse(row.updated_at)>Date.parse(value.updated_at))return publish();row=value;return publish();},setConnection(value){connection=value;return publish();},refresh:publish,snapshot:()=>riderLocationState(row,{riderId,enabled,connection,now:now()}),dispose(){disposed=true;if(timer!==null)clearTimer(timer);timer=null;row=null;}};
}

export function buildRiderLocationPayload(position,{userId,now=Date.now()}={}){
 const point=deliveryPoint(position?.coords),capturedAt=position?.timestamp;
 if(typeof userId!=='string'||!userId||!point||typeof capturedAt!=='number'||!Number.isFinite(capturedAt)||now-capturedAt>RIDER_LOCATION_MAX_AGE_MS||capturedAt-now>30000)throw Error('A recent GPS fix is required. Check location permission and try again.');
 const accuracy=position.coords.accuracy;
 return {user_id:userId,latitude:point.lat,longitude:point.lon,accuracy_m:typeof accuracy==='number'&&Number.isFinite(accuracy)&&accuracy>0?accuracy:null,availability:'available',updated_at:new Date(capturedAt).toISOString()};
}
