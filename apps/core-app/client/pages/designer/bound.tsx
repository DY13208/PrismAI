import { call } from '../external-api.js';
import { useState, useEffect } from 'react';
import type { Slot } from '@puckeditor/core';
export type Source = { name: string; tables: string[]; revision: string };
type Result = {
  columns: string[];
  rows: (string | number | boolean | null)[][];
};
export type Blocks = {
  Heading: { text: string; size: string };
  Note: { text: string };
  Table: { title: string; binding: string; columns: string; limit: number };
  Metric: { title: string; binding: string; field: string; operation: string };
  Columns: { left: Slot; right: Slot };
};
export function Bound({
  sources,
  binding,
  title,
  columns,
  limit,
  operation,
}: {
  sources: Source[];
  binding: string;
  title: string;
  columns: string;
  limit: number;
  operation?: string;
}) {
  const [result, setResult] = useState<Result>();
  const [error, setError] = useState('');
  const source = sources.find((x) => binding.startsWith(x.name + '/'));
  const table = source ? binding.slice(source.name.length + 1) : '';
  useEffect(() => {
    const ctrl = new AbortController();

    if (!source || !source.tables.includes(table)) return;
    const timer = setTimeout(() => {
      call<Result>(
        'rows',
        {
          name: source.name,
          revision: source.revision,
          table,
          columns: columns
            .split(/[,，]/)
            .map((v) => v.trim())
            .filter(Boolean),
          limit,
        },
        ctrl.signal,
      )
        .then((data) => {
          if (!ctrl.signal.aborted) setResult(data);
        })
        .catch((e: Error) => {
          if (!ctrl.signal.aborted) setError(e.message);
        });
    }, 300);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [binding, source, table, columns, limit]);
  if (!source || !source.tables.includes(table))
    return (
      <section className='vp-card'>
        <strong>{title}</strong>
        <p>
          {binding
            ? '绑定失效，请重新选择数据表'
            : '在右侧属性中选择已授权的数据表'}
        </p>
      </section>
    );
  const rows = result?.rows ?? [];
  const seen = new Map<string, number>();
  function rowKey(row: Result['rows'][number]) {
    const key = JSON.stringify(row);
    const count = (seen.get(key) ?? 0) + 1;
    seen.set(key, count);
    return key + count;
  }
  const numbers = rows
    .map((r) => r[0])
    .filter((n) => n !== null && n !== '' && typeof n !== 'boolean')
    .map(Number)
    .filter(Number.isFinite);
  const total = numbers.reduce((a, b) => a + b, 0);
  const metric =
    operation === 'count'
      ? rows.length
      : !columns.trim() || !numbers.length
        ? null
        : operation === 'sum'
          ? total
          : total / numbers.length;
  return (
    <section className='vp-card'>
      <div className='vp-top'>
        <strong>{title}</strong>
        <small>{binding}</small>
      </div>
      {error || !result ? (
        <p role='status'>{error || '读取中…'}</p>
      ) : operation ? (
        <>
          <b className='vp-number'>
            {metric === null
              ? '请指定数值字段'
              : metric.toLocaleString('zh-CN', { maximumFractionDigits: 2 })}
          </b>
          <small>
            前 {limit} 行内 ·{' '}
            {operation === 'sum'
              ? '合计'
              : operation === 'avg'
                ? '平均值'
                : '记录数'}
          </small>
        </>
      ) : !rows.length ? (
        <p>暂无记录</p>
      ) : (
        <div className='vp-scroll'>
          <table>
            <thead>
              <tr>
                {result.columns.map((c) => (
                  <th key={c}>{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={rowKey(r)}>
                  {r.map((v, j) => (
                    <td key={result.columns[j]}>{String(v ?? '—')}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
