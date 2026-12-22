import type { Config } from '@puckeditor/core';
import { Bound, type Blocks, type Source } from './bound.js';
export function makeConfig(sources: Source[]): Config<Blocks> {
  const options = sources.flatMap((s) =>
    s.tables.map((t) => ({
      label: s.name + ' · ' + t,
      value: s.name + '/' + t,
    })),
  );
  const binding = {
    type: 'select' as const,
    label: '数据源 / 数据表',
    options: [{ label: '请选择已授权表', value: '' }, ...options],
  };
  const title = { type: 'text' as const, label: '区块名称' };
  return {
    components: {
      Heading: {
        label: '标题',
        fields: {
          text: { type: 'text', label: '标题文字' },
          size: {
            type: 'radio',
            label: '字号',
            options: [
              { label: '大标题', value: 'large' },
              { label: '小标题', value: 'small' },
            ],
          },
        },
        defaultProps: { text: '业务概览', size: 'large' },
        render: ({ text, size }) => (
          <h2 className={'vp-heading ' + size}>{text}</h2>
        ),
      },
      Note: {
        label: '文本说明',
        fields: { text: { type: 'textarea', label: '正文' } },
        defaultProps: { text: '点击区块，在属性栏修改内容。' },
        render: ({ text }) => <p className='vp-note'>{text}</p>,
      },
      Columns: {
        label: '双栏布局',
        fields: {
          left: { type: 'slot', disallow: ['Columns'] },
          right: { type: 'slot', disallow: ['Columns'] },
        },
        defaultProps: { left: [], right: [] },
        render: ({ left: Left, right: Right }) => (
          <div className='vp-grid'>
            <Left />
            <Right />
          </div>
        ),
      },
      Table: {
        label: '数据表格',
        fields: {
          title,
          binding,
          columns: {
            type: 'text',
            label: '字段名（逗号分隔，留空取前 12 列）',
          },
          limit: {
            type: 'select',
            label: '最多显示',
            options: [10, 25, 50].map((value) => ({
              label: value + ' 行',
              value,
            })),
          },
        },
        defaultProps: {
          title: '数据明细',
          binding: '',
          columns: '',
          limit: 10,
        },
        render: ({ title, binding, columns, limit }) => (
          <Bound
            key={JSON.stringify([binding, columns, limit])}
            {...{ title, binding, columns, limit, sources }}
          />
        ),
      },
      Metric: {
        label: '样本指标',
        fields: {
          title,
          binding,
          field: { type: 'text', label: '数值字段名（计数可留空）' },
          operation: {
            type: 'select',
            label: '前 50 行内统计',
            options: [
              { label: '记录数', value: 'count' },
              { label: '合计', value: 'sum' },
              { label: '平均值', value: 'avg' },
            ],
          },
        },
        defaultProps: {
          title: '样本记录',
          binding: '',
          field: '',
          operation: 'count',
        },
        render: ({ title, binding, field, operation }) => (
          <Bound
            key={JSON.stringify([binding, field])}
            {...{ title, binding, operation, sources }}
            columns={field}
            limit={50}
          />
        ),
      },
    },
  };
}
