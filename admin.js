const kinds = [['exams','모의고사'],['scores','과목 성적'],['goals','시험 목표']];

export function setupAdmin(db, el, refreshRecords) {
  const panel = el('adminPanel');
  const list = el('adminRecords');
  const status = el('adminStatus');
  const kind = el('adminKind');
  const deleted = el('adminDeleted');
  const next = el('adminNext');
  let owner = null, version = 0, offset = 0, busy = false;

  kind.replaceChildren(...kinds.map(([value,label]) => new Option(label,value)));

  async function load() {
    const current = ++version;
    const account = owner;
    list.replaceChildren();
    next.hidden = true;
    status.textContent = '관리 기록을 불러오는 중입니다.';
    try {
      const response = await db.rpc('edu_admin_list_records', {
        p_kind:kind.value, p_deleted:deleted.checked, p_limit:20, p_offset:offset
      });
      if (current !== version || owner !== account) return;
      if (response.error) throw response.error;
      for (const record of response.data.records) {
        const item = document.createElement('li');
        const title = document.createElement('strong');
        title.textContent = record.label;
        const summary = document.createElement('p');
        summary.textContent = record.summary;
        item.append(title,summary);
        const actions = deleted.checked ? [['restore','복원'],['purge','영구삭제']] : [['trash','휴지통으로 이동']];
        for (const [action,label] of actions) {
          const button = document.createElement('button');
          button.type = 'button';
          button.textContent = label;
          button.onclick = async () => {
            if (busy || current !== version || !owner) return;
            const question = action === 'purge' ?
              '이 기록을 영구삭제할까요? 영구삭제한 기록은 복구할 수 없습니다.' :
              action === 'restore' ? '이 기록을 복원할까요?' : '이 기록을 휴지통으로 이동할까요?';
            if (!confirm(question)) return;
            busy = true;
            panel.querySelectorAll('button,select,input').forEach(control => {control.disabled=true;});
            try {
              const result = await db.rpc('edu_admin_record_action', {p_kind:kind.value,p_key:record.key,p_action:action});
              if (result.error) throw result.error;
              if (current !== version || owner !== account) return;
              await refreshRecords();
              await load();
              status.textContent = label + ' 완료';
            } catch (error) {
              if (owner === account) status.textContent = error.code === '23505' ?
                '같은 기록이 이미 있어 복원할 수 없습니다.' :
                error.code === '42501' ? '관리 권한을 확인해 주세요.' : '처리하지 못했습니다. 목록을 새로고침해 확인해 주세요.';
            } finally {
              busy = false;
              panel.querySelectorAll('button,select,input').forEach(control => {control.disabled=false;});
            }
          };
          item.append(button);
        }
        list.append(item);
      }
      next.hidden = !response.data.has_more;
      el('adminPrevious').hidden = offset === 0;
      status.textContent = response.data.records.length ? '' : '표시할 기록이 없습니다.';
    } catch {
      if (current === version) status.textContent = '관리 기록을 불러오지 못했습니다. 다시 조회해 주세요.';
    }
  }

  el('adminReload').onclick = () => {offset=0;return load();};
  kind.onchange = deleted.onchange = () => {offset=0;return load();};
  next.onclick = () => {offset+=20;return load();};
  el('adminPrevious').onclick = () => {offset=Math.max(0,offset-20);return load();};

  return async user => {
    const account = user?.id ?? null;
    if (account === owner) return;
    owner = account;
    const current = ++version;
    panel.hidden = true;
    list.replaceChildren();
    status.textContent = '';
    offset = 0;
    if (!account || typeof db.rpc !== 'function') return;
    try {
      const result = await db.rpc('edu_admin_context');
      if (current !== version || owner !== account || result.error || result.data?.is_admin !== true) return;
      panel.hidden = false;
      await load();
    } catch {
      panel.hidden = true;
    }
  };
}
