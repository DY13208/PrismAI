// Run after node build.mjs. Exercises the embedded console against a mocked API.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {readFileSync} from 'node:fs'

const html=readFileSync(new URL('./preview.html',import.meta.url),'utf8')
const browser=await chromium.launch({channel:'chrome'})
const roles=['member','admin','root']
try{
 for(const role of roles){
  const page=await browser.newPage({viewport:{width:1366,height:900}})
  const writes=[]
  const people=[{id:'1',name:'Test Member',username:'member',email:'member@example.test',role:'member',managed:true,git:true,disabled:false}]
  const json=(route,value)=>route.fulfill({json:value})
  await page.route('http://prism.test/**',r=>{
   const req=r.request(),path=new URL(req.url()).pathname
   if(path==='/')return r.fulfill({contentType:'text/html',body:'<iframe data-prism-user="9" data-name="Test" src="/console" style="width:100vw;height:100vh;border:0"></iframe>'})
   if(path==='/console')return r.fulfill({contentType:'text/html',body:html})
   if(path.endsWith('/portal'))return json(r,{id:'9',name:'Test',role,admin:role==='root'})
   if(path.endsWith('/state'))return json(r,{revision:0,catalog:{people:[],tools:[]},dev:{},keys:[],logs:[],me:{id:'9',name:'Test',account:'test'}})
   if(path.endsWith('/logs')||path.endsWith('/repos'))return json(r,[])
   if(path.endsWith('/repos/discover'))return json(r,{registered:[{id:1,url:'http://127.0.0.1:13002/prism/collaboration',ref:'main',data:{items:[],error:''}}],items:[{path:'test/personal-private',url:'http://127.0.0.1:13002/test/personal-private',ref:'main',private:true,description:'个人仓库',permission:'admin'}],more:false})
   if(path.endsWith('/shares'))return json(r,{url:'http://share.test',links:[],bundles:[],offers:[]})
   if(path.endsWith('/accounts')){
    if(req.method()==='POST'){const body=req.postDataJSON();writes.push(body);if(body.role)people[0].role=body.role;return json(r,{ok:true})}
    return json(r,{items:people,total:people.length,pageSize:6})
   }
   return json(r,{})
  })
  await page.goto('http://prism.test/')
  const frame=page.frameLocator('iframe'),nav=frame.getByRole('complementary',{name:'主导航'})
  await nav.getByRole('button',{name:'运营概览',exact:true}).waitFor()
  for(const name of ['企业客户','AI 专家','Skills 技能','MCP 服务','代码仓库','版本发布','合规检查','安装包管理','授权管理','调用记录','使用分析','组合包','分享管理','系统交付'])assert.equal(await nav.getByRole('button',{name,exact:true}).count(),1,role+': '+name)
  for(const name of ['账号管理','系统设置'])assert.equal(await nav.getByRole('button',{name,exact:true}).count(),role==='member'?0:1,role+': '+name)
  if(role==='member'){
   await nav.getByRole('button',{name:'代码仓库',exact:true}).click()
   await frame.getByRole('link',{name:'test/personal-private'}).waitFor()
   await frame.getByRole('link',{name:'prism/collaboration'}).waitFor()
   assert.equal(await frame.getByRole('button',{name:'添加同步'}).count(),0)
   assert.equal(await frame.getByRole('button',{name:'新建仓库'}).count(),0)
   assert.equal(await frame.getByRole('button',{name:'移除仓库'}).count(),0)
   await nav.getByRole('button',{name:'AI 专家',exact:true}).click()
   assert.equal(await frame.getByRole('button',{name:'新增AI 专家'}).count(),0)
   await nav.getByRole('button',{name:'分享管理',exact:true}).click()
   await frame.getByText('还没有分享',{exact:true}).waitFor()
   assert.equal(await frame.getByRole('button',{name:'创建分享'}).count(),0)
   await page.keyboard.press('Control+k')
   await frame.getByRole('combobox',{name:'全局搜索'}).fill('系统设置')
   assert.equal(await frame.getByRole('option').filter({hasText:'系统设置'}).count(),0)
  }else{
   await nav.getByRole('button',{name:'账号管理',exact:true}).click()
   await frame.getByText('Test Member',{exact:true}).waitFor()
   assert.equal(await frame.getByRole('button',{name:'开通账号'}).count(),role==='root'?1:0)
   if(role==='root'){
    await frame.getByRole('button',{name:'Test Member的操作'}).click()
    await frame.getByRole('button',{name:'编辑用户'}).click()
    await frame.getByLabel('角色',{exact:true}).selectOption('admin')
    await frame.getByRole('button',{name:'保存修改'}).click()
    await frame.getByText('用户信息及角色已更新',{exact:true}).waitFor()
    assert.deepEqual(writes,[{id:'1',role:'admin'}])
   }
  }
  await page.close()
  console.log('ok',role)
 }
}finally{await browser.close()}
