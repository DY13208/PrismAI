import { createPortal } from 'react-dom';
import { DataTable } from '#components/data-table';
import { FeedbackForm } from '#components/feedback-form';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Puck, Render, type Data } from '@puckeditor/core';
import '@puckeditor/core/puck.css';
import './style.css';
import { useNavigate, useSearchParams } from 'react-router';
import {
  PanelsTopLeft,
  Plus,
  Database,
  Code2,
  Eye,
  Pencil,
  Save,
  ArrowLeft,
} from 'lucide-react';
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { Button } from '#components/ui/button';
import { Input } from '#components/ui/input';
import { Textarea } from '#components/ui/textarea';
import {
  Dialog,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogContent,
} from '#components/ui/dialog';
import { call } from '../external-api.js';
import { type Source } from './bound.js';
import { makeConfig } from './blocks.js';
type Page = {
  title: string;
  id: string;
  revision: string;
  updated: string;
  data: Data;
};
function draft(): Page {
  return {
    title: '业务概览',
    id: '',
    revision: '',
    updated: '',
    data: {
      root: { props: {} },
      content: [
        {
          type: 'Heading',
          props: { id: 'Heading-1', text: '业务概览', size: 'large' },
        },
        {
          type: 'Note',
          props: {
            id: 'Note-1',
            text: '在右侧为表格选择已授权的数据表，然后保存并预览。',
          },
        },
        {
          type: 'Table',
          props: {
            id: 'Table-1',
            title: '业务明细',
            binding: '',
            columns: '',
            limit: 10,
          },
        },
      ],
    },
  };
}
export default function Designer() {
  const [pages, setPages] = useState<Page[]>();
  const [sources, setSources] = useState<Source[]>([]);
  const [msg, setMsg] = useState('');
  const [params] = useSearchParams();
  const navigate = useNavigate();
  useEffect(() => {
    Promise.all([call<Page[]>('pages'), call<Source[]>('list')])
      .then(([p, s]) => {
        setSources(s);
        setPages(p);
      })
      .catch((e: Error) => setMsg(e.message));
  }, []);
  const actions = (p: Page) => (
    <div className='flex gap-2'>
      <Button
        variant='outline'
        onClick={() => void navigate('?page=' + p.id + '&mode=view')}
      >
        <Eye />
        查看
      </Button>
      <Button onClick={() => void navigate('?page=' + p.id)}>
        <Pencil />
        编辑
      </Button>
    </div>
  );
  const id = params.get('page');
  const page = id === 'new' ? draft() : pages?.find((p) => p.id === id);
  if (!pages)
    return (
      <PageContainer>
        <p role='status'>{msg || '正在读取页面…'}</p>
      </PageContainer>
    );
  if (page)
    return (
      <Canvas
        key={page.id}
        initial={page}
        sources={sources}
        preview={params.get('mode') === 'view'}
        saved={(p) =>
          setPages((old) => [p, ...(old ?? []).filter((o) => o.id !== p.id)])
        }
      />
    );
  return (
    <PageContainer>
      <PageHeader
        title='页面设计'
        description='用拖拽区块搭建业务页面，或导入 AI 生成的页面 JSON。仅超级管理员可用。'
        actions={
          <div className='flex gap-2'>
            <Button
              variant='outline'
              onClick={() => void navigate('/settings/database-explorer')}
            >
              <Database />
              数据源
            </Button>
            <Button onClick={() => void navigate('?page=new')}>
              <Plus />
              新建页面
            </Button>
          </div>
        }
      />
      {id && <p role='alert'>页面不存在</p>}
      {!!pages.length && (
        <DataTable
          data={pages}
          getRowId={(p) => p.id}
          showSelectedCount={false}
          columns={[
            {
              id: 'title',
              header: '页面名称',
              cell: ({ row }) => <strong>{row.original.title}</strong>,
            },
            {
              id: 'blocks',
              header: '顶层区块',
              cell: ({ row }) => row.original.data.content.length,
            },
            {
              id: 'time',
              header: '更新于',
              cell: ({ row }) =>
                new Date(row.original.updated).toLocaleString(),
            },
            {
              id: 'actions',
              header: () => <span className='sr-only'>操作</span>,
              cell: ({ row }) => actions(row.original),
            },
          ]}
          renderCard={(row) => (
            <div className='space-y-3'>
              <strong>{row.original.title}</strong>
              {actions(row.original)}
            </div>
          )}
        />
      )}
      {!pages.length && (
        <section className='vp-empty'>
          <PanelsTopLeft size={36} />
          <h2>创建第一个业务页面</h2>
          <p>从标题、说明和表格开始。新页面不会自动读取任何外部表。</p>
          <Button onClick={() => void navigate('?page=new')}>从示例开始</Button>
        </section>
      )}
    </PageContainer>
  );
}
function Canvas({
  initial,
  sources,
  preview,
  saved,
}: {
  initial: Page;
  sources: Source[];
  preview: boolean;
  saved: (p: Page) => void;
}) {
  const config = useMemo(() => makeConfig(sources), [sources]);
  const [page, setPage] = useState(initial);
  const [view, setView] = useState(preview);
  const [json, setJson] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [dirty, setDirty] = useState(!page.id);
  const [version, setVersion] = useState(0);
  const data = useRef<Data>(initial.data);
  const [canvas, setCanvas] = useState(initial.data);
  const navigate = useNavigate();
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  async function save() {
    if (!page.title.trim()) {
      setError('请填写页面名称');
      return;
    }
    const snapshot = data.current;
    setBusy(true);
    setError('');
    try {
      const result = await call<Page>('pages/save', {
        id: page.id,
        title: page.title,
        revision: page.revision,
        data: snapshot,
      });
      saved(result);
      setPage(result);
      setDirty(data.current !== snapshot);
      if (!page.id) void navigate('?page=' + result.id, { replace: true });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function apply() {
    setBusy(true);
    setError('');
    try {
      const raw: unknown = JSON.parse(
        (json ?? '')
          .trim()
          .replace(/^\x60{3}(?:json)?/i, '')
          .replace(/\x60{3}$/, ''),
      );
      const validated = await call<Data>('pages/save', {
        validateOnly: true,
        data: raw,
      });
      data.current = validated;
      setCanvas(validated);
      setDirty(true);
      setVersion((n) => n + 1);
      setJson(undefined);
    } catch (e) {
      setError(
        e instanceof SyntaxError
          ? '请输入完整的页面 JSON'
          : (e as Error).message,
      );
    } finally {
      setBusy(false);
    }
  }
  const leave = () => {
    if (!dirty || confirm('离开将丢弃未保存的修改，确认离开？'))
      void navigate('/designer');
  };
  return createPortal(
    <div className='vp-shell'>
      <div className='vp-bar'>
        <Button variant='ghost' disabled={busy} onClick={leave}>
          <ArrowLeft />
          页面
        </Button>
        {view ? (
          <strong>{page.title}</strong>
        ) : (
          <FeedbackForm
            values={() => ({ title: page.title })}
            savedValues={{ title: initial.title }}
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            <Input
              aria-label='页面名称'
              className='max-w-56'
              disabled={busy}
              maxLength={80}
              value={page.title}
              onChange={(e) => {
                setDirty(true);
                setPage({ ...page, title: e.target.value });
              }}
            />
          </FeedbackForm>
        )}
        <small role='status'>{dirty ? '待保存' : '已保存'}</small>
        <div className='flex-1' />
        {!view && (
          <Button
            variant='outline'
            onClick={() => {
              setError('');
              setJson(JSON.stringify(data.current, null, 2));
            }}
          >
            <Code2 />
            AI 导入 / 导出
          </Button>
        )}
        <Button
          variant='outline'
          disabled={busy}
          onClick={() => {
            setCanvas(data.current);
            setView(!view);
          }}
        >
          {view ? (
            <>
              <Pencil />
              编辑
            </>
          ) : (
            <>
              <Eye />
              预览
            </>
          )}
        </Button>
        {!view && (
          <Button disabled={busy} onClick={() => void save()}>
            <Save />
            {busy ? '保存中…' : '保存页面'}
          </Button>
        )}
      </div>
      {error && json === undefined && (
        <p role='alert' className='text-destructive px-4'>
          {error}
        </p>
      )}
      {view ? (
        <div className='vp-view'>
          <Render config={config} data={canvas} />
        </div>
      ) : (
        <div className='vp-editor' inert={busy}>
          <Puck
            key={version}
            config={config}
            data={canvas}
            iframe={{ enabled: false }}
            headerTitle='拖拽设计'
            onChange={(next) => {
              data.current = next;
              setDirty(true);
            }}
            renderHeaderActions={() => <small>拖入组件 · 点击编辑属性</small>}
          />
        </div>
      )}
      <Dialog
        open={json !== undefined}
        onOpenChange={(value) => {
          if (!value && !busy) {
            setJson(undefined);
            setError('');
          }
        }}
      >
        <DialogContent className='sm:max-w-2xl max-h-[90dvh] overflow-auto'>
          <DialogHeader>
            <DialogTitle>AI 页面 JSON</DialogTitle>
            <DialogDescription>
              复制当前配置给 Coding Agent，或粘贴其返回的
              JSON。应用后仍需保存。仅支持以下区块，不执行 React 源码或脚本。
            </DialogDescription>
          </DialogHeader>
          <div className='text-sm space-y-2'>
            <p>
              每个区块含 type 和 props，props.id 必须唯一。支持
              Heading、Note、Columns、Table、Metric。binding
              格式为「连接名/表名」。
            </p>
            <p className='break-all'>
              可绑定表 ·{' '}
              {sources
                .flatMap((s) => s.tables.map((t) => s.name + '/' + t))
                .join('、') || '暂无，请先到数据库设置添加并选表'}
            </p>
          </div>
          <FeedbackForm
            values={() => ({ json })}
            savedValues={{ json: JSON.stringify(canvas, null, 2) }}
          >
            <Textarea
              className='font-mono text-xs h-64'
              aria-label='页面 JSON'
              value={json ?? ''}
              onChange={(e) => setJson(e.target.value)}
            />
          </FeedbackForm>
          {error && (
            <p role='alert' className='text-destructive'>
              {error}
            </p>
          )}
          <DialogFooter>
            <Button
              variant='outline'
              onClick={() => {
                setJson(undefined);
                setError('');
              }}
            >
              取消
            </Button>
            <Button disabled={busy} onClick={() => void apply()}>
              应用到画布
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>,
    document.body,
  );
}
