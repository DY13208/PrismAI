import React from 'react'
import * as D from '@radix-ui/react-dialog'
import {Activity,Copy,ArchiveRestore,Bell,Blocks,Bot,Building2,CalendarDays,ChartNoAxesCombined,CircleHelp,CloudUpload,FolderGit2,Layers,Package,Plug,Search,Settings,Share2,Sparkles,Trash2,Upload,Users,X, type LucideIcon} from 'lucide-react'

const icons:[RegExp,LucideIcon,string][]=[
 [/复制/,Copy,'#4276c9'],
 [/删除|停用|停止|退出/,Trash2,'#e45850'],
 [/恢复|回滚/,ArchiveRestore,'#25856c'],
 [/导入/,CloudUpload,'#3383da'],
 [/企业客户/,Building2,'#447ada'],
 [/专家/,Bot,'#8255dd'],
 [/技能/,Blocks,'#219679'],
 [/MCP/,Plug,'#347dd9'],
 [/组合包/,Layers,'#8058d6'],
 [/成员|账户|个人/,Users,'#437ccc'],
 [/仓库/,FolderGit2,'#d48026'],
 [/发布/,Upload,'#3678dd'],
 [/分享/,Share2,'#188a77'],
 [/搜索/,Search,'#53657f'],
 [/到期/,Bell,'#ce8122'],
 [/日程/,CalendarDays,'#3678dd'],
 [/简报/,Sparkles,'#8654d7'],
 [/调用/,Activity,'#22856c'],
 [/留存|指标/,ChartNoAxesCombined,'#4776c5'],
 [/帮助/,CircleHelp,'#347dd9'],
 [/选择产品/,Package,'#c97a26'],
]
const hints:Record<string,string>={
 '导入企业客户':'上传客户表格，确认预览后导入',
 '新增企业客户':'填写企业名称和联系方式',
 '创建分享':'选择分享内容和访问方式',
 '新建组合包':'组合多个产品和版本',
 '全局搜索':'查找客户、产品或页面',
 '到期提醒':'未来 7 天内到期的授权',
 '调用详情':'查看本次调用的执行结果',
 '选择产品':'选择要管理的产品',
}
export function GateFrame({title,kind=title,disabled=false,children}:{title:string,kind?:string,disabled?:boolean,children:React.ReactNode}){
 const [,Icon,tint]=icons.find(([pattern])=>pattern.test(kind))??[null,Settings,'#566479']
 return <>
  <div className="agent-gate__header">
   <div className="agent-gate__art" aria-hidden="true"><span className="gateIcon" style={{color:tint}}><Icon size={25} strokeWidth={1.85}/></span></div>
   <div className="agent-gate__copy">
    <D.Title className="agent-gate__title">{title}</D.Title>
    {hints[title]&&<div className="agent-gate__description">{hints[title]}</div>}
   </div>
   <D.Close type="button" aria-label="关闭" className="agent-gate__tap agent-gate__undo" disabled={disabled}><X size={17}/></D.Close>
  </div>
  <div className="gateBody">{children}</div>
 </>
}
