import {createContext,useContext} from 'react'
export const Locale=createContext<'zh'|'en'>('zh')
const labels:Record<string,string>={
 '全部论文':'All papers','论文标题':'Paper title','编辑资料':'Edit details','作者（每行一位）':'Authors (one per line)','发布年份':'Publication year','年份未知':'Unknown year','整篇备注':'Paper remark','标签':'Tags','移除标签':'Remove tag','暂无标签':'No tags yet','添加标签':'Add tag','保存':'Save','等待补全':'Metadata pending','部分资料缺失':'Partial metadata','资料已获取':'Metadata retrieved','获取未完成，可重试':'Lookup incomplete; retry available','重新获取':'Refresh metadata','正在获取…':'Fetching…','所有年份':'All years','所有评分':'All ratings','最低评分':'Minimum rating','评分':'Rating','清除评分':'Clear rating','排序':'Sort','评分优先':'Highest rating','年份优先':'Newest year','清除筛选':'Clear filters','最后阅读日期':'Last read','没有符合条件的论文':'No matching papers','搜索标题、作者、标签或备注':'Search title, author, tag or remark',
 '切换到日间模式':'Switch to day mode','切换到夜间模式':'Switch to night mode','日间模式':'Day mode','夜间模式':'Night mode',
 '设置':'Settings','本机 AI 工具':'Local AI tools','未检测到':'Not found','选择程序':'Choose executable','完成':'Done','关闭':'Close',
 '论文资料库':'Paper library','本地 PDF':'Local PDF','选择 PDF 文件':'Open PDF','从 arXiv 导入':'Import from arXiv','论文编号或 arXiv 链接':'Paper ID or arXiv link','导入':'Import','正在导入论文…':'Opening paper…','最近阅读':'Recent papers','导入第一篇论文后，可以在这里继续阅读。':'Import a paper to start reading.',
 '隐藏笔记':'Hide notes','显示笔记':'Show notes','阅读笔记':'Reading notes','选中原文，即可高亮、写笔记或询问 AI。':'Select text to highlight it, add a note, or ask AI.','笔记':'Note','写下你的理解…':'Write a note…','选段问答':'Passage Q&A','AI 工具':'AI provider','问题':'Question','针对这段原文提问…':'Ask about this passage…','正在生成…':'Generating…','取消':'Cancel','发送问题':'Send question','高亮':'Highlight','写笔记':'Add note','问 AI':'Ask AI','请解释这段内容。':'Explain here.',
 '上一页':'Previous','下一页':'Next','缩小':'Zoom out','放大':'Zoom in','本页缺少可选择的文本层':'This page has no selectable text.',
 '资料库位置':'Library location','打开资料库文件夹':'Open library folder','删除整条记录':'Delete passage record','删除这轮问答':'Delete this Q&A','删除':'Delete','将同时移除高亮、笔记、草稿及全部问答。':'This removes the highlight, note, draft and all Q&A for this passage.',
 '已有问答正在进行':'A request is already running','请输入问题':'Enter a question','找不到选段':'Passage not found','请选择可执行文件':'Choose an executable file','PDF 超过 200 MB':'PDF exceeds 200 MB','问答已取消':'Request cancelled','请求超时，请重试':'Request timed out. Please try again.','回复过长':'Response too long','CLI 调用失败':'CLI request failed','CLI 返回了空回复':'CLI returned an empty answer','论文编号无效':'Invalid paper ID','文件缺少 PDF 标识':'Invalid PDF file','请输入 arXiv 摘要页或 PDF 链接':'Enter an arXiv abstract or PDF link','arXiv 编号格式无效':'Invalid arXiv ID','请求来源无效':'Invalid request origin','未知 AI 工具':'Unknown AI provider'
}
export function useText(){
 const lang=useContext(Locale)
 return (s:string)=>lang==='zh'?s:labels[s]??s.replace(/^请先安装 (.+) 或指定可执行文件$/,'Install $1 or choose its executable').replace(/^arXiv 下载失败（HTTP (\d+)）$/,'arXiv download failed (HTTP $1)')
}
