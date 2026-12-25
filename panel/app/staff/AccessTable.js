'use client';
import { useEffect, useRef } from 'react';

// Pages × roles as checkboxes, grouped in sections. The box in a section row ticks or unticks the whole section for that role.
// Plain named checkboxes inside a form: the server action reads them as `<role>|<page>`.
export default function AccessTable({ roles, sections, initial, canEdit, adminOnly }) {
  const form = useRef(null);
  const sync = () => {
    form.current?.querySelectorAll('input[data-all]').forEach(all => {
      const cells = [...form.current.querySelectorAll(`input[data-sec="${all.dataset.all.split('|')[0]}"][data-role="${all.dataset.all.split('|')[1]}"]:not(:disabled)`)];
      const n = cells.filter(c => c.checked).length;
      all.checked = cells.length > 0 && n === cells.length;
      all.indeterminate = n > 0 && n < cells.length;
    });
  };
  useEffect(sync, []);
  const toggleSection = e => {
    const [sec, role] = e.target.dataset.all.split('|');
    form.current.querySelectorAll(`input[data-sec="${sec}"][data-role="${role}"]:not(:disabled)`).forEach(c => { c.checked = e.target.checked; });
    sync();
  };
  return (
    <div ref={form} className="table-wrap access">
      <table>
        <thead><tr><th>صفحه</th><th>مدیر</th>{roles.map(r => <th key={r.key}>{r.label}</th>)}</tr></thead>
        {sections.map(([title, pages], si) => (
          <tbody key={title}>
            <tr className="sec-row">
              <th>{title}</th>
              <td><input type="checkbox" checked disabled aria-label={`${title}: مدیر`} /></td>
              {roles.map(r => (
                <td key={r.key}><input type="checkbox" data-all={`${si}|${r.key}`} disabled={!canEdit} onChange={toggleSection} aria-label={`همه‌ی «${title}» برای ${r.label}`} /></td>
              ))}
            </tr>
            {pages.map(([page, label]) => (
              <tr key={page}>
                <td>{label}</td>
                <td><input type="checkbox" checked disabled aria-label={`${label}: مدیر`} /></td>
                {roles.map(r => (
                  <td key={r.key}>
                    <input type="checkbox" name={`${r.key}|${page}`} data-sec={si} data-role={r.key} defaultChecked={(initial[r.key] || []).includes(page)}
                      disabled={!canEdit || adminOnly.includes(page)} onChange={sync} aria-label={`${label}: ${r.label}`} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        ))}
      </table>
    </div>
  );
}
