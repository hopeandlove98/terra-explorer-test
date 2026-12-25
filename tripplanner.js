/* Terra Explorer Test 10A – private trip planning, source-labelled route layers.
   No new database or stored API secrets. Network requests are explicit. */
(()=>{
'use strict';
const STORAGE='terra-private-trips10a';
const API='https://api.heigit.org';
const CREDIT='© openrouteservice.org by HeiGIT | Map data © OpenStreetMap contributors';
const blank=()=>({id:null,name:'',start:null,goal:null,parking:[],selected:null,via:[],back:[],mode:'one',notes:''});
let draft=blank(), dlg=null, pick=null, result=null, busy=false, key='', consent=false, generation=0, trails=null, trailErrors=0;
let message='', choices=[], choiceRole=null, showChoices=false;
const routeGroup=map?L.layerGroup().addTo(map):null, pointGroup=map?L.layerGroup().addTo(map):null;
const launch=btn('🥾 Turplan',()=>open());launch.id='trip10map';$('mapwrap').append(launch);
const banner=el('div');banner.id='trip10pick';banner.hidden=true;$('mapwrap').append(banner);
const legend=el('div');legend.id='trip10legend';legend.hidden=true;$('mapwrap').append(legend);
const copy=v=>JSON.parse(JSON.stringify(v));
const coord=p=>[p.lat,p.lon];
const lnglat=p=>[p.lon,p.lat];
const valid=p=>!!p&&Number.isFinite(p.lat)&&Number.isFinite(p.lon)&&Math.abs(p.lat)<=90&&Math.abs(p.lon)<=180;
const point=(lat,lon,name,source='Kartpunkt')=>({lat:Number(lat),lon:Number(lon),name:String(name||'Kartpunkt').slice(0,150),source});
const distance=(a,b)=>L.latLng(a.lat,a.lon).distanceTo([b.lat,b.lon]);
const total=ps=>ps.reduce((n,p,i)=>n+(i?distance(ps[i-1],p):0),0);
const km=m=>m<1000?Math.round(m)+' m':(m/1000).toLocaleString('nb-NO',{maximumFractionDigits:2})+' km';
const time=s=>{let m=Math.max(0,Math.round(s/60));return (m>=60?Math.floor(m/60)+' t ':'')+(m%60)+' min'};
const showCoord=p=>valid(p)?p.lat.toFixed(6)+', '+p.lon.toFixed(6):'Ikke valgt';
const park=()=>draft.parking.find(p=>p.id===draft.selected)||null;
const walkStart=()=>park()||draft.start;
const id=()=>globalThis.crypto?.randomUUID?.()||Date.now()+'-'+Math.random().toString(36).slice(2);
const routePoints=()=>{
 const start=walkStart();
 if(!valid(start)||!valid(draft.goal))throw Error('Velg start eller parkering, og turmål først.');
 let path=[start,...draft.via,draft.goal];
 if(draft.mode==='return')path=path.concat(path.slice(0,-1).reverse());
 if(draft.mode==='loop')path=path.concat(draft.back,start);
 if(path.some(p=>!valid(p)))throw Error('Ugyldige rutepunkter.');
 if(total(path)<1)throw Error('Start og mål må være forskjellige.');
 return path;
};
function say(s){message=s;const out=$('trip10status');if(out)out.textContent=s;}
function resetResult(){generation++;result=null;say('');draw();}
function change(fn){if(busy)return;fn();resetResult();render();}
function mark(p,label,cls){if(!valid(p))return;L.marker(coord(p),{interactive:false,keyboard:false,icon:L.divIcon({className:'trip10pin '+cls,html:label,iconSize:[29,29],iconAnchor:[14,14]})}).addTo(pointGroup);}
function draw(fit=false){
 if(!map)return;
 routeGroup.clearLayers();pointGroup.clearLayers();
 let pts=[];
 const add=(p,l,c)=>{if(valid(p)){mark(p,l,c);pts.push(coord(p));}};
 add(draft.start,'S','trip10start');
 draft.parking.forEach(p=>add(p,'P','trip10parking'));
 if(showChoices&&choiceRole===showCoord(draft.goal))choices.forEach((p,i)=>{if(!draft.parking.some(x=>distance(x,p)<2))add(p,'P'+(i+1),'trip10parking');});
 draft.via.forEach((p,i)=>add(p,String(i+1),''));
 if(draft.mode==='loop')draft.back.forEach((p,i)=>add(p,'R'+(i+1),''));
 add(draft.goal,'M','trip10finish');
 if(result){
  if(result.drive){L.polyline(result.drive.points,{color:'#38bdf8',weight:5,opacity:.9,interactive:false}).addTo(routeGroup);pts.push(...result.drive.points);}
  if(result.walk){L.polyline(result.walk.points,{color:'#a855f7',weight:5,opacity:.95,dashArray:result.kind==='manual'?'7 7':null,interactive:false}).addTo(routeGroup);pts.push(...result.walk.points);}
 }
 legend.hidden=!result;
 if(result)legend.textContent=(result.drive?'Blå: bilrute\n':'')+(result.kind==='manual'?'Lilla stiplet: egen tegning (ikke ruteberegnet)':'Lilla: foreslått gangrute')+(result.kind==='auto'?'\n'+CREDIT:'');
 if(fit&&pts.length){following=false;if(watch!==null)$('gps').textContent='◎ Følg meg';map.fitBounds(pts,{padding:[38,38],maxZoom:17});}
}
function hideMap(){routeGroup?.clearLayers();pointGroup?.clearLayers();legend.hidden=true;}
function setPoint(role,p){
 if(!valid(p))return say('Ugyldige koordinater.');
 if((role==='via'||role==='back')&&draft[role].length>=30)return say('Maks 30 rutepunkter per del.');
 if(role==='parking'&&draft.parking.length>=20&&!draft.parking.some(x=>distance(p,x)<2))return say('Maks 20 parkeringsalternativer.');
 change(()=>{
  if(role==='start')draft.start=p;
  else if(role==='goal')draft.goal=p;
  else if(role==='parking'){
   const existing=draft.parking.find(x=>distance(p,x)<2);
   if(existing){draft.selected=existing.id;return;}
   
   const n={...p,id:id()};draft.parking.push(n);draft.selected=n.id;
  }else if(role==='via'||role==='back'){if(draft[role].length<30)draft[role].push(p);}
 });
}
function startPick(role){
 if(!map)return say('Kartet er utilgjengelig.');
 if(routeDrawing||$('measure').textContent==='Avslutt måling'||$('navpick9c'))return say('Avslutt pågående kartvalg, måling eller rutetegning først.');
 if(busy)return;
 pick=role;dlg?.close();menuState(false);
 const labels={start:'startpunkt',goal:'turmål',parking:'parkeringssted',via:'rutepunkt på vei til målet',back:'rutepunkt på retur'};
 banner.replaceChildren(el('span','Trykk på kartet: '+labels[role]),btn('Avbryt',()=>{pick=null;banner.hidden=true;open();}));banner.hidden=false;
}
window.terraTripPick=p=>{
 if(!pick)return false;
 const role=pick;pick=null;banner.hidden=true;
 setPoint(role,point(p.lat,p.lng,({start:'Startpunkt',goal:'Turmål',parking:'Mulig parkering',via:'Rutepunkt',back:'Returpunkt'})[role]));
 open();return true;
};
function section(title){const a=el('section');a.className='tripsection';if(title)a.append(el('h3',title));return a;}
function buttons(...children){const a=el('div');a.className='tripbuttons';a.append(...children);return a;}
function note(t,cls='tripmuted'){const a=el('p',t);a.className=cls;return a;}
function link(t,url){const a=el('a',t);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a;}
function button(t,f,disable=false){const b=btn(t,f);b.type='button';if(disable||busy)b.disabled=true;return b;}
function gps(role){
 if(!lastFix||Date.now()-lastFix.timestamp>30000)return say('Slå på GPS og vent på en fersk posisjon først.');
 const c=lastFix.coords;
 setPoint(role,point(c.latitude,c.longitude,'GPS-posisjon','Privat GPS'));
}
function fromItems(role,container){
 const sel=el('select');sel.setAttribute('aria-label','Velg registrert funn');
 sel.append(new Option('Velg fra mine funn eller ønskeliste',''));
 items.filter(valid).forEach(p=>sel.append(new Option(p.name+(p.details?.wish?' · ønskeliste':''),p.id)));
 container.append(sel,button('Bruk valgt funn',()=>{const p=items.find(x=>x.id===sel.value);if(p)setPoint(role,point(p.lat,p.lon,p.name,'Privat funn'));else say('Velg et funn først.');}));
}
function picker(role){
 const outer=el('details');outer.append(el('summary','Velg på annen måte'));
 const name=el('input');name.placeholder='Navn (valgfritt)';name.setAttribute('aria-label','Punktnavn');
 const lat=el('input'),lon=el('input');
 lat.type=lon.type='number';lat.step=lon.step='any';lat.placeholder='Breddegrad';lon.placeholder='Lengdegrad';lat.setAttribute('aria-label','Breddegrad');lon.setAttribute('aria-label','Lengdegrad');
 const co=el('div');co.className='tripcoords';co.append(lat,lon);
 outer.append(name,co,button('Bruk koordinater',()=>{if(!lat.value.trim()||!lon.value.trim())return say('Fyll inn begge koordinatene.');setPoint(role,point(lat.value,lon.value,name.value||'Valgte koordinater'));}));
 fromItems(role,outer);
 const q=el('input');q.placeholder='Søk etter offentlig stedsnavn';q.setAttribute('aria-label','Søk etter stedsnavn');let out=el('div');
 const search=button('Søk hos Kartverket',async()=>{
  if(!q.value.trim())return;
  search.disabled=true;out.textContent='Søker…';
  try{
   const u=new URL('https://ws.geonorge.no/stedsnavn/v1/navn');
   u.search=new URLSearchParams({sok:q.value.trim(),treffPerSide:10});
   const r=await fetch(u,{signal:AbortSignal.timeout(12000),credentials:'omit'});if(!r.ok)throw Error('HTTP '+r.status);
   const data=await r.json();out.replaceChildren();
   for(const row of data.navn||[]){const p=row.representasjonspunkt;if(valid(p)){const n=row.stedsnavn?.[0]?.skrivemåte||q.value;out.append(button(n+' · '+(row.kommuner?.[0]?.kommunenavn||''),()=>setPoint(role,point(p.lat,p.lon,n,'Kartverket stedsnavn'))));}}
   if(!out.children.length)out.textContent='Ingen treff.';
  }catch(e){out.textContent='Søk utilgjengelig. Prøv kart eller koordinater.';}finally{search.disabled=false;}
 });
 outer.append(q,search,out,note('Stedsnavnsøk sender søkeordet til Kartverket.'));
 return outer;
}
function pointSection(role,title,p){
 const a=section(title);
 a.append(el('p',p?p.name:'Ikke valgt'),note(showCoord(p)),buttons(button('Velg på kart',()=>startPick(role)),button('GPS (lokalt)',()=>gps(role)),button('Fjern',()=>change(()=>draft[role]=null),!p)),picker(role));
 return a;
}
function listPoints(a,role,label){
 a.append(el('h3',label));
 for(const [i,p] of draft[role].entries()){
  a.append(note((i+1)+'. '+p.name+' · '+showCoord(p)),buttons(button('↑',()=>change(()=>{[draft[role][i-1],draft[role][i]]=[draft[role][i],draft[role][i-1]]}),i===0),button('↓',()=>change(()=>{[draft[role][i],draft[role][i+1]]=[draft[role][i+1],draft[role][i]]}),i===draft[role].length-1),button('Fjern punkt',()=>change(()=>draft[role].splice(i,1)))));
 }
 a.append(button('＋ Kartpunkt',()=>startPick(role),draft[role].length>=30),picker(role));
}
async function request(path,body){
 const r=await fetch(API+path,{method:'POST',credentials:'omit',headers:{Authorization:key,'Content-Type':'application/json','Accept':'application/json, application/geo+json'},body:JSON.stringify(body),signal:AbortSignal.timeout(25000)});
 if(!r.ok)throw Error(r.status===401||r.status===403?'Nøkkel, tilgang eller kvote avvist.':r.status===429?'For mange oppslag. Vent og prøv igjen.':'Ruteforslag utilgjengelig (HTTP '+r.status+').');
 return r.json();
}
function allowed(ps){
 if(!key||!consent){say('Åpne Rutetjeneste og aktiver din egen testnøkkel først.');return false;}
 if(ps.some(p=>p.source?.startsWith('Privat'))){say('Private funn og GPS-posisjoner sendes ikke til HeiGIT. Bruk manuell rute, eller velg offentlige, ikke-personlige kartpunkter.');return false;}
 return confirm('Send kun de valgte, offentlige kartkoordinatene til HeiGIT? Ikke bruk adresser, private funn eller posisjoner som kan identifisere personer. Ingen løpende GPS sendes.');
}
async function runTask(fn){
 if(busy)return;
 busy=true;let gen=++generation;render();
 try{await fn(gen);}catch(e){if(gen===generation)say(e.name==='TimeoutError'?'Tjenesten svarte ikke. Prøv senere.':e.message||'Nettverksfeil. Prøv manuell rute.');}
 finally{busy=false;render();}
}
function manual(){
 try{const p=routePoints();result={kind:'manual',walk:{points:p.map(coord),meters:total(p),seconds:total(p)/4000*3600}};say('Egen tegning: kontroller stier, terreng og lovlig adkomst.');draw();render();}
 catch(e){say(e.message);}
}
async function directions(points,profile){
 // Coordinates are submitted longitude first as specified by the provider.
 const j=await request('/openrouteservice/v2/directions/'+profile+'/geojson',{coordinates:points.map(lnglat),instructions:true,language:'en',units:'m'});
 const f=j.features?.[0],g=f?.geometry,s=f?.properties?.summary;
 if(g?.type!=='LineString'||!Array.isArray(g.coordinates)||g.coordinates.length<2||!Number.isFinite(s?.distance)||!Number.isFinite(s?.duration)||s.distance<0||s.duration<0)throw Error('Ingen brukbar rute returnert.');
 if(g.coordinates.some(c=>!Array.isArray(c)||!Number.isFinite(c[0])||!Number.isFinite(c[1])))throw Error('Ugyldig rutegeometri.');
 const pointsOut=g.coordinates.map(c=>point(c[1],c[0],''));
 if(pointsOut.some(p=>!valid(p)))throw Error('Ugyldig rutegeometri.');
 const gap=Math.max(distance(points[0],pointsOut[0]),distance(points.at(-1),pointsOut.at(-1)));
 // Warn if requested waypoint is not on the returned route. No inferred connector drawn.
 let maxGap=gap;
 for(const p of points.slice(1,-1)){
  const n=pointsOut.reduce((m,q)=>Math.min(m,distance(p,q)),Infinity);
  maxGap=Math.max(maxGap,n);
 }
 const steps=(f.properties.segments||[]).flatMap(s=>s.steps||[]).filter(s=>typeof s.instruction==='string'&&Number.isFinite(s.distance)).slice(0,300).map(s=>({instruction:s.instruction,meters:s.distance}));
 return {points:pointsOut.map(coord),meters:s.distance,seconds:s.duration,gap:maxGap,steps};
}
function auto(){
 let ps;try{ps=routePoints();}catch(e){return say(e.message);}
 if(ps.length>50)return say('For mange punkter for automatisk ruteberegning. Fjern noen, eller bruk egen tegning.');
 const parking=park(),drive=parking&&draft.start&&distance(parking,draft.start)>2?[draft.start,parking]:null;
 if(!allowed([...ps,...(drive||[])]))return;
 runTask(async gen=>{
  result=null;draw();say('Beregner gangrute langs registrert veinett og stier…');
  const walk=await directions(ps,'foot-hiking');
  let car=null,warning='';
  if(drive){say('Beregner bilrute til valgt parkering…');try{car=await directions(drive,'driving-car');}catch(e){warning=' Bilrute ikke tilgjengelig: '+e.message;}}
  if(gen!==generation)return;
  result={kind:'auto',walk,drive:car};draw();
  say('Forslag hentet. Kontroller adkomst, stiforhold og skilting.'+warning+(Math.max(walk.gap,car?.gap||0)>30?' Merk: ruten kan slutte et stykke fra et valgt punkt.':''));
 });
}
function findParking(){
 if(!valid(draft.goal))return say('Velg et turmål først.');
 if(!allowed([draft.goal]))return;
 const p=draft.goal;
 runTask(async gen=>{
  say('Søker etter kartlagte parkeringsplasser innen 2 km fra turmålet…');
  const j=await request('/openpoiservice/v0/pois',{request:'pois',geometry:{geojson:{type:'Point',coordinates:lnglat(p)},buffer:2000},filters:{category_ids:[601]},limit:30});
  if(!Array.isArray(j.features))throw Error('Parkeringstjenesten returnerte ukjent svar.');
  if(gen!==generation)return;
  showChoices=false;choices=j.features.filter(f=>f.geometry?.type==='Point'&&Array.isArray(f.geometry.coordinates)&&Number.isFinite(f.geometry.coordinates[0])&&Number.isFinite(f.geometry.coordinates[1])).map(f=>{
   const tags=f.properties?.osm_tags||{};
   return {...point(f.geometry.coordinates[1],f.geometry.coordinates[0],tags.name||f.properties?.name||'Kartlagt parkering','HeiGIT / OpenStreetMap'),access:typeof tags.access==='string'?tags.access:'ukjent',fee:typeof tags.fee==='string'?tags.fee:'ukjent'};
  }).filter(x=>valid(x)&&!['private','no'].includes(x.access)&&distance(x,p)<=2100).sort((a,b)=>distance(a,p)-distance(b,p)).slice(0,15);
  choiceRole=showCoord(p);say(choices.length?'Velg et forslag. Avstanden er luftlinje; skilting og tilgang må kontrolleres.':'Ingen kartlagte forslag funnet. Velg et punkt manuelt.');
 });
}
function parkingSection(){
 const a=section('3. Parkering (valgfritt)');
 a.append(note('Velg parkering som start på fotturen. Startpunktet kan da brukes som avreisested med bil.'));
 if(!draft.parking.length)a.append(el('p','Ingen parkeringspunkter valgt.'));
 for(const p of draft.parking){
  a.append(el('p',(p.id===draft.selected?'✓ ':'')+p.name),note(showCoord(p)+(valid(draft.goal)?' · '+km(distance(p,draft.goal))+' i luftlinje til målet':'')),note('Kilde: '+p.source+' · Lovlig parkering er ikke bekreftet.'),buttons(button(p.id===draft.selected?'Valgt':'Bruk som turstart',()=>change(()=>draft.selected=p.id),p.id===draft.selected),button('Fjern',()=>change(()=>{draft.parking=draft.parking.filter(x=>x.id!==p.id);if(draft.selected===p.id)draft.selected=null;}))));
 }
 a.append(buttons(button('＋ Parkeringspunkt på kart',()=>startPick('parking')),button('Bruk start uten parkering',()=>change(()=>draft.selected=null),!park())),picker('parking'));
 a.append(button('Finn parkering nær turmålet',findParking),note('Kartlagte forslag fra HeiGIT / OpenStreetMap. Kan være ufullstendige eller utdaterte; ingen garanti for tilgang, avgift eller plass.'));
 if(choiceRole===showCoord(draft.goal)&&choices.length){a.append(button('Vis parkeringsforslag på kart',()=>{showChoices=true;dlg.close();draw(true);}));for(let [i,p] of choices.entries()){a.append(note('P'+(i+1)+' · '+p.name+' · '+km(distance(p,draft.goal))+' luftlinje · tilgang: '+({yes:'registrert åpen',public:'registrert offentlig',customers:'kunder',permissive:'tillatelse kan trekkes tilbake'}[p.access]||'ukjent')+' · avgift: '+({yes:'registrert avgift',no:'registrert uten avgift'}[p.fee]||'ukjent')),button('Velg dette punktet',()=>setPoint('parking',p)));}a.append(note(CREDIT),link('Lisens CC BY-SA 4.0','https://creativecommons.org/licenses/by-sa/4.0/'));}
 return a;
}
function toggleTrails(){
 if(!map)return say('Kartet er utilgjengelig.');
 if(trails&&map.hasLayer(trails)){map.removeLayer(trails);say('Kartverkets fotruter skjult.');render();return;}
 if(!trails){
  trails=L.tileLayer.wms('https://wms.geonorge.no/skwms1/wms.friluftsruter2',{layers:'Fotrute',format:'image/png',transparent:true,version:'1.1.1',attribution:'© Kartverket – Turrutebasen (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>)',maxZoom:19,pane:'terrain41'});
  trails.on('tileerror',()=>{if(++trailErrors===3)say('Kartverkets fotruter kunne ikke lastes. Prøv senere.');});
 }
 trailErrors=0;trails.addTo(map);say('Fotruter fra Kartverket aktivert. Dekningen varierer.');render();
}
function settings(){
 const a=el('details');a.append(el('summary','Rutetjeneste (valgfri test)'));
 a.append(note('Egen HeiGIT Standard-nøkkel kreves for automatisk rute og parkeringsoppslag. Nøkkelen beholdes bare i minnet mens siden er åpen, aldri i GitHub, lokal lagring eller Supabase.'),link('Opprett / administrer API-nøkkel','https://account.heigit.org/'),el('p'),link('Les gjeldende vilkår','https://account.heigit.org/info/tos'),el('p'),link('API-dokumentasjon','https://playground.heigit.org/'));
 const input=el('input');input.type='password';input.autocomplete='off';input.placeholder=key?'Nøkkel aktiv – skriv for å bytte':'Din egen API-nøkkel';input.setAttribute('aria-label','HeiGIT API-nøkkel');
 const check=el('input');check.type='checkbox';check.checked=consent;const label=el('label');label.append(check,document.createTextNode(' Jeg har lest vilkårene og bruker kun offentlige, ikke-personlige kartkoordinater.'));
 a.append(input,label,buttons(button('Aktiver testnøkkel',()=>{if(!check.checked)return say('Les og godta vilkårene først.');if(!input.value.trim()&&!key)return say('Lim inn egen nøkkel.');key=input.value.trim()||key;input.value='';consent=true;say('Testnøkkel aktiv i denne økten.');render();}),button('Fjern nøkkel',()=>{key='';consent=false;input.value='';choices=[];showChoices=false;if(result?.kind==='auto')resetResult();else draw();say('Nøkkel fjernet.');render();})),note('For offentlig lansering: verifiser vilkår og personvern, og bruk en beskyttet serverintegrasjon med kvotekontroll. Ingen delt nøkkel i denne pakken.'),note(key&&consent?'Testnøkkel aktiv':'Ikke aktiv'));
 return a;
}
function resultCard(){
 const a=section('5. Ruteforslag');
 if(!result){a.append(note('Beregn en rute eller tegn inn rutepunkter. Ingen automatisk linje tegnes uten et gyldig svar.'));return a;}
 const g=el('div');g.className='tripmetric';
 const add=(label,value)=>{const t=el('article');t.append(el('strong',value),el('small',label));g.append(t);};
 add('Til fots',km(result.walk.meters));add(result.kind==='manual'?'Ca. tid ved 4 km/t':'Estimert gangtid',time(result.walk.seconds));
 if(result.drive){add('Med bil',km(result.drive.meters));add('Estimert kjøretid',time(result.drive.seconds));}
 a.append(g,note(result.kind==='manual'?'Stiplet lilla – egen tegning mellom punkter, ikke en rute som følger stier automatisk. Tidsanslaget tar ikke hensyn til terreng.':'Heltrukken lilla – gangforslag. Blå – bilforslag (hvis tilgjengelig).'));
 if(result.kind==='auto'){
  if(Math.max(result.walk.gap,result.drive?.gap||0)>30)a.append(note('Et valgt punkt ligger omtrent '+km(Math.max(result.walk.gap,result.drive?.gap||0))+' fra rutens nærmeste geometripunkt. Siste adkomst er ikke bekreftet.','tripwarn'));
  a.append(note(CREDIT),link('Resultatlisens CC BY-SA 4.0','https://creativecommons.org/licenses/by-sa/4.0/'));
  for(const [label,r] of [['Gangbeskrivelse',result.walk],['Kjørebeskrivelse',result.drive]])if(r?.steps?.length){const d=el('details');d.append(el('summary',label+' (engelsk fra tjenesten)'));for(let step of r.steps)d.append(note(step.instruction+' · '+km(step.meters)));a.append(d);}
 }
 a.append(buttons(button('Vis rute på kart',()=>{dlg.close();draw(true);}),button('Kompass til turmålet',()=>{if(!draft.goal)return;dlg.close();navigateTo(draft.goal);}),button('Skjul rute',()=>{hideMap();dlg.close();})));
 return a;
}
function saveTrip(){
 if(!draft.name.trim())return say('Gi turen et navn først.');
 if(!valid(walkStart())||!valid(draft.goal))return say('Velg start eller parkering og turmål før lagring.');
 const item={...copy(draft),id:draft.id||id(),savedAt:new Date().toISOString()};
 const existing=readLocal(STORAGE);
 if(!persist(STORAGE,[...existing.filter(x=>x.id!==item.id),item]))return say('Turen kunne ikke lagres.');
 draft.id=item.id;say('Turen er lagret privat på denne enheten.');render();
}
function saved(){
 const a=section('Mine private turplaner');
 const arr=readLocal(STORAGE);
 if(!arr.length)a.append(note('Ingen lagrede turer ennå.'));
 for(const t of arr){
  if(!t||typeof t.id!=='string'||!valid(t.goal))continue;
  a.append(el('p',t.name||'Uten navn'),note((t.goal.name||'Turmål')+' · '+(t.mode==='return'?'Tur/retur':t.mode==='loop'?'Rundtur':'Én vei')),buttons(button('Åpne',()=>{draft={...blank(),...copy(t)};choices=[];resetResult();say('Turplan hentet. Beregn automatisk rute på nytt ved behov.');render();}),button('Slett',()=>{if(confirm('Slette denne private turplanen?')&&persist(STORAGE,arr.filter(x=>x.id!==t.id))){if(draft.id===t.id)draft.id=null;render();}})));
 }
 a.append(note('Bare planen og egne rutepunkter lagres. Automatisk rutegeometri hentes på nytt; planene synkroniseres ikke til skyen.'));
 return a;
}
function render(){
 if(!dlg?.open)return;
 const scroll=dlg.scrollTop,wasSettings=dlg.querySelector('#trip10settings')?.open;
 const bar=el('div');bar.className='tripbar';bar.append(el('h2','🥾 Turplanlegger'),btn('Lukk',()=>dlg.close()));
 const status=el('p',message);status.id='trip10status';status.setAttribute('role','status');status.className='tripwarn';
 const title=el('input');title.value=draft.name;title.placeholder='Navn på turen';title.setAttribute('aria-label','Navn på turen');title.oninput=()=>draft.name=title.value;
 const head=section();head.append(title,buttons(button('Ny tur',()=>{if(confirm('Starte en ny turplan? Ulagrede endringer fjernes.')){draft=blank();choices=[];resetResult();render();}}),button('Lagre tur',saveTrip)));
 const points=section('4. Rutevalg');
 const mode=el('select');mode.setAttribute('aria-label','Rutetype');for(const [v,t] of [['one','Én vei'],['return','Tur/retur – samme rutepunkter'],['loop','Rundtur – egne returpunkter']])mode.append(new Option(t,v));mode.value=draft.mode;mode.onchange=()=>change(()=>draft.mode=mode.value);
 points.append(mode);listPoints(points,'via','Rutepunkter på vei til turmålet');if(draft.mode==='loop')listPoints(points,'back','Rutepunkter på vei tilbake');
 const n=el('textarea');n.placeholder='Notater om adkomst, sti, parkering og forhold';n.value=draft.notes;n.oninput=()=>draft.notes=n.value;points.append(n,buttons(button('Tegn egen rute',manual),button('Beregn gang- / bilrute',auto)),button(trails&&map?.hasLayer(trails)?'Skjul Kartverkets fotruter':'Vis Kartverkets fotruter',toggleTrails),note('Kartverket – Turrutebasen, CC BY 4.0. Laget viser registrerte ruter, ikke en sikkerhetsgodkjenning.'));
 const conf=settings();conf.id='trip10settings';conf.open=!!wasSettings;
 dlg.replaceChildren(bar,status,head,pointSection('start','1. Avreisested / start',draft.start),pointSection('goal','2. Turmål',draft.goal),parkingSection(),points,resultCard(),conf,saved(),note('Kontroller alltid privat vei, parkering, ferdselsrett, vær og terreng. Ikke følg et ruteforslag inn i farlige gruver eller ufremkommelig terreng.','tripwarn'));
 if(busy){for(const x of dlg.querySelectorAll('input,select,textarea,button'))if(x!==bar.lastChild)x.disabled=true;}
 dlg.scrollTop=scroll;
}
function open(){
 menuState(false);if(!map)return alert('Kartet kunne ikke lastes. Prøv igjen med nett.');
 if(dlg?.open)return;
 const d=el('dialog');dlg=d;d.id='trip10dialog';document.body.append(d);d.onclose=()=>{d.remove();if(dlg===d)dlg=null;};d.showModal();render();
}
$('trip10a').onclick=open;
})();
