import {UploadCard} from './UploadCard'
import React,{useState} from 'react'
import Excel from 'exceljs'
import {ZipReader,BlobReader} from '@zip.js/zip.js'
import {Download} from 'lucide-react'
import {empty,type Entry} from './Catalog'
import {downloadFile} from './Packages'
const columns=['企业名称','联系人','联系邮箱','客户负责人','客户备注']
export async function template(){
 const book=new Excel.Workbook(),sheet=book.addWorksheet('企业客户',{views:[{state:'frozen',ySplit:1}]})
 sheet.columns=columns.map((header,i)=>({header,width:[36,18,36,20,48][i],style:{numFmt:'@'}}))
 sheet.getRow(1).height=28
 sheet.getRow(1).eachCell(cell=>{cell.font={color:{argb:'FFFFFFFF'},bold:true};cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF182339'}};cell.alignment={vertical:'middle',indent:1}})
 sheet.autoFilter='A1:E1'
 const info=book.addWorksheet('填写说明')
 info.getColumn(1).width=92
 info.addRows([['请在「企业客户」工作表中从第 2 行起填写，每行一家企业。'],['企业名称必填。其余字段选填，邮箱请使用标准格式。'],['每次最多 1000 家。请使用纯文本，勿使用公式。重复名称会跳过。']])
 downloadFile(new Blob([await book.xlsx.writeBuffer()]),'企业客户导入模板.xlsx')
}
type Row={id:number,person:Entry,issue:string}
export function Customers({people,save}:{people:Entry[],save:(a:Entry[])=>void}){
 const [rows,set]=useState<Row[]>([]),[error,warn]=useState(''),[busy,wait]=useState(false)
 async function read(file:File){
  set([]);warn('');wait(true)
  try{
   if(!file.name.toLowerCase().endsWith('.xlsx')||file.size>4*1024*1024)throw Error('请选择 4 MB 以内的 .xlsx 表格。')
   const zip=new ZipReader(new BlobReader(file),{useWebWorkers:false})
   let bytes=0,num=0
   try{for await(const f of zip.getEntriesGenerator()){bytes+=f.uncompressedSize;if(++num>250||bytes>16*1024*1024||f.encrypted)throw Error('表格过大或已加密，请使用空白模板重新填写。')}}finally{await zip.close()}
   const book=new Excel.Workbook()
   await book.xlsx.load(await file.arrayBuffer())
   const sheet=book.getWorksheet('企业客户')||book.worksheets[0]
   if(!sheet||sheet.rowCount>1001||sheet.columnCount>100)throw Error('请每次导入不超过 1000 行的客户数据。')
   const headers=columns.map(n=>sheet.getRow(1).values instanceof Array?(sheet.getRow(1).values as any[]).findIndex(v=>String(v).trim()===n):-1)
   if(headers.some(h=>h<1))throw Error('表头不匹配，请使用本页提供的模板。')
   const seen=new Set(people.map(p=>p.name.toLowerCase()))
   const list:Row[]=[]
   sheet.eachRow((row,id)=>{
    if(id===1)return
    const cells=headers.map(h=>row.getCell(h))
    const vals=cells.map(c=>c.text.trim())
    if(!vals.some(Boolean))return
    const [name,contact,email,owner,description]=vals
    const issue=cells.some(c=>c.formula)||vals.some(v=>/^[=+@-]/.test(v))?'请使用纯文本':!name?'缺少企业名称':seen.has(name.toLowerCase())?'企业名称重复':email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)?'邮箱格式错误':vals.some((v,i)=>v.length>(i===4?500:80))?'字段过长':''
    if(!issue)seen.add(name.toLowerCase())
    list.push({id,person:{...empty(4,0),name,contact,email,owner,description},issue})
   })
   if(!list.length)throw Error('没有客户数据，请从第 2 行开始填写。')
   set(list)
  }catch(e){warn(e instanceof Error?e.message:'读取失败，请检查表格。')}finally{wait(false)}
 }
 const valid=rows.filter(x=>!x.issue)
 return <><UploadCard busy={busy} error={error} load={read} clear={()=>{set([]);warn('')}}/>
 <div className="templateRow"><span>企业名称必填，其余字段选填</span><button onClick={template}><Download size={15}/>下载 Excel 模板</button></div>
 {!!rows.length&&<><p>可新增 {valid.length} 家，跳过 {rows.length-valid.length} 行。不会覆盖已有客户。</p>
 <div className="related">{rows.map(({id,person,issue})=><div className="row" key={id}>第 {id} 行 · {person.name||'未填写'}<span className={issue?'dangerText':''}>{issue||'可导入'}</span></div>)}</div>
 <footer><button className="primary" disabled={!valid.length} onClick={()=>save(valid.map((x,i)=>({...x.person,id:people.length+i})))}>确认导入 {valid.length} 家</button></footer></>}
 </>
}
