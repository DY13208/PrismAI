// Return only rule matches, never file contents, arguments or filenames.
export function review(info,paths,body){
 const has=re=>paths.some(p=>re.test(p))
 const docs=body.slice(0,524288)
 const test=re=>re.test(docs)
 const scripts=has(/\.(py|[cm]?js|ts|sh)$/i)
 const inputs=test(/输入|上传|参数|必填|字段|数据源|input|parameters?|arguments?/i)
 const output=test(/输出|生成|导出|返回|保存为|结果|output|response|returns?/i)
 const example=test(/示例|举例|例如|比如|example|e\.g\.|sample/i)||has(/(^|\/)(samples?|examples?)\//i)
 const testFiles=has(/(^|\/)(tests?|specs?|evals?|fixtures?)(\/|[._-])|[._-](test|spec)\./i)
 return {files:info.files,scripts,checks:[
 [true,true,test(/隐私|敏感|脱敏|personal data|privacy|confidential/i),test(/授权|权限|只读|确认后|permission|credentials?|read.only/i),test(/安全|风险|警告|禁止|注意事项|security|warning|caution/i)],
 [!!info.version,test(/异常|失败|出错|错误|error|exception|fail/i),test(/重试|回退|恢复|跳过|终止|停止|retry|fallback|abort/i),test(/校验|检查|核对|验证|validate|verify|check/i),testFiles],
 [!!info.description,test(/适用|场景|当用户|何时|触发|when to use|use when|trigger/i),inputs,test(/环境|依赖|安装|版本要求|python|node\.?js|requirements|install|dependencies/i),example],
 [!!info.name,!!info.description,!!info.version,test(/^#{1,4}\s+\S/m)||has(/(^|\/)readme\.md$/i),!info.notes?.length&&/(^|\/)(skill\.md|agents?\.md|expert\.(md|json|yaml)|plugin\.json|server\.json|mcp\.json|package\.json|pyproject\.toml)$/i.test(info.path)],
 [inputs,output,test(/步骤|流程|第一步|^\s*1[.、)]\s*|workflow|step 1/im),example&&output,test(/预期|验收|成功时|应当|应为|达标|expected|assert|success criteria/i)]
 ]}
}
