/* The same counts and dated field winners feed all three public screens. */
(async function () {
  const root = document.querySelector('[data-unified]');
  if (!root) return;
  const mode = root.dataset.unified, scope = document.createElement('section');
  scope.className = 'unified-panel'; root.append(scope);
  function el(parent, tag, text) {
    const n = document.createElement(tag);
    if (text !== undefined) n.textContent = text;
    parent.append(n); return n;
  }
  async function load(file) {
    const r = await fetch(file);
    if (!r.ok) throw Error('HTTP '+r.status);
    return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).json();
  }
  const fmt = n => n.toLocaleString('ru-RU');
  const date = n => n ? new Date(n*1000).toLocaleString('ru-RU',{timeZone:'Europe/Moscow',dateStyle:'short',timeStyle:'short'})+' МСК' : 'дата неизвестна';
  const heading = el(scope,'h2', mode==='history'?'Динамика общего реестра':'Общий срез по станциям');
  const note = el(scope,'p','Загружаем общий срез…');
  try {
    const data=await load('unified_counts.json.gz'), days=data.days, cities=days.at(-1)[1], labels=data.labels;
    note.textContent='Бензонавт + ГдеБЕНЗ · '+date(data.at)+'. Для каждого поля берём последнюю датированную отметку. Без подтверждения за 72 ч статус не считается актуальным.';
    const form=el(scope,'form'), label=el(form,'label','Город или посёлок '), input=el(label,'input');
    input.setAttribute('list','unified-towns'); input.placeholder='Все населённые пункты'; input.autocomplete='off';
    const list=el(form,'datalist'); list.id='unified-towns';
    const keys=Object.keys(cities);
    for (const key of keys) el(list,'option').value=key;
    el(form,'button','Показать').type='submit';
    const area=el(scope,'div');area.setAttribute('aria-live','polite');
    const args=new URLSearchParams(location.search);
    input.value=args.get('city')||'';
    let registryPromise,version=0;
    const sum=obj=>Object.values(obj).reduce((s,n)=>s+n,0);
    function counts(collection,selected) {
      const out={};
      for(const k of selected) for(const [s,n] of Object.entries(collection[k]||{})) out[s]=(out[s]||0)+n;
      return out;
    }
    async function render() {
      const id=++version; area.replaceChildren();
      const val=input.value.trim().toLocaleLowerCase('ru');
      const selected=val?keys.filter(k=>k.toLocaleLowerCase('ru')===val || k.split(' · ')[0].toLocaleLowerCase('ru')===val):keys;
      if (!selected.length) {el(area,'p','Такого города нет в реестре. Выберите название из списка.');return;}
      const c=counts(cities,selected);
      if(val && selected.length>1) el(area,'p','Найдены одноимённые пункты. Для отдельного среза выберите название с регионом.');
      const title=selected.length===1?selected[0]:val?input.value:'Весь реестр';
      el(area,'h3',title+' · '+fmt(sum(c))+' карточек после сопоставления');
      const stats=el(area,'div');stats.className='unified-stats';
      for(const [key,n] of Object.entries(c).sort((a,b)=>b[1]-a[1])) el(stats,'span',(labels[key]||key)+': '+fmt(n));
      if(mode==='history') {
        el(area,'p','Последний общий срез каждого дня, по Москве. История начинается с внедрения этой методики; прошлые ряды одного источника не пересчитаны.');
        const table=el(area,'table'), head=el(table,'thead'), tr=el(head,'tr');
        for(const name of ['Дата','Карточек','Есть бензин','Только ДТ','Нет бензина','Неясно / устарело']) el(tr,'th',name);
        const body=el(table,'tbody');
        for(const [d,col] of [...days].reverse()) {
          const s=counts(col,val?selected:Object.keys(col)), row=el(body,'tr');
          for(const n of [d,sum(s),s.yes||0,s.diesel_only||0,s.no||0,(s.unknown||0)+(s.stale||0)+(s.conflict||0)])el(row,'td',n);
        }
      }
      if(mode!=='registry') {
        const link=el(area,'a','Открыть карточки АЗС →');link.href='stations_detail.html'+(val?'?city='+encodeURIComponent(input.value):'');return;
      }
      if(!val) {
        el(area,'p','Выберите населённый пункт, чтобы открыть станции, цены и происхождение отметок.');return;
      }
      registryPromise ||= load('unified_registry.json.gz').catch(e=>{registryPromise=null;throw e});
      const reg=await registryPromise;
      if(id!==version)return;
      if(reg.at!==data.at) throw Error('Идёт обновление среза — перезагрузите страницу');
      for(const k of selected) for(const [name,addr,ids,fields] of reg.cities[k]||[]) {
        const card=el(area,'details'); const st=fields.status;
        el(card,'summary',name+' — '+(labels[st[0]]||st[0])+(addr?' · '+addr:''));
        el(card,'p','Статус: '+(st[2]||'без отметки')+' · '+date(st[1])+'. Карточки: '+Object.entries(ids).map(([s,i])=>(s==='gd'?'ГдеБЕНЗ ':'Бензонавт ')+i).join(' / '));
        const ul=el(card,'ul');
        for(const [field,[v,t,src]] of Object.entries(fields).sort()) {
          if(field==='status')continue;
          const [kind,g]=field.split(':');
          const price=kind==='price';
          el(ul,'li',g+' · '+(labels[v]||v)+(price&&typeof v==='number'?' ₽/л':'')+' · '+src+' · '+date(t)
            +(price && t && data.at-t>72*3600?' · старая цена':''));
        }
      }
    }
    function run(){render().catch(e=>{area.textContent='Не удалось загрузить карточки: '+e.message;});}
    form.addEventListener('submit',e=>{e.preventDefault();run();});run();
  } catch(e) {heading.textContent='Общий срез недоступен';note.textContent=e.message;}
})();
