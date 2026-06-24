import { createDeepInfra } from "@ai-sdk/deepinfra";
import { generateText } from "ai";


//이 코드 사용 전 다음 명령어를 CLI에 입력
//npm install ai @ai-sdk/deepinfra


//"" 안에 api Key 입력,  **key값은 절대 git에 올려선 안됨
const deepinfra = createDeepInfra({
  apiKey: "",
});

//deepinfra(" ") 안에 사용할 모델명
//prompt:" " 안에 질문 내용 


// 아래는 모델명 예시
// "meta-llama/Meta-Llama-3.1-8B-Instruct-Turbo"
// "microsoft/phi-4"
// (일반 Llama-3.1-8B는 사용불가..)


const { text, usage, finishReason } = await generateText({
  model: deepinfra("meta-llama/Meta-Llama-3.1-8B-Instruct-Turbo"),
  prompt: `I'll use you as a schedule management model,
            and you'll respond in Korean.
            Given my existing schedule, I'll suggest a new one.
            Determine if it conflicts with the existing schedule,
            suggest an appropriate alternative.
            Adjust the following schedule:
            Original schedule: Monday, 1:00 PM to 3:00 PM.
            Additional schedule: Monday, 2:00 PM to 2:30 PM.`,

});

console.log(text);
console.log(usage);
console.log(finishReason);

