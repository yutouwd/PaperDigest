import {memo} from 'react'
import 'katex/dist/katex.min.css'
import {renderAnswer} from './answer-markdown'

export const Answer=memo(function Answer({text}:{text:string}){
  return <div className="chat-answer" dangerouslySetInnerHTML={{__html:renderAnswer(text)}}/>
})
