title: 题目类型
description: Fuiz 的 14 种题目类型，以及每种适合做什么。
words: 题型 种类 问卷 调查 投票 反馈 判断 对错 是非 单选 多选 填空 主观题 简答 文字 排序 拼图 连线 配对

## 有正确答案的题目 {#questions-with-a-right-answer}

这些题目计分。

### {kind:quiz} {#quiz}
玩家从最多 {max_answers} 个文字或图片选项中选择。正确答案可以有一个或多个。

### {kind:true-false} {#true-false}
玩家判断一句话是否正确。

### {kind:type-answer} {#type-answer}
玩家输入答案。把你接受的每种写法都加上。除非你打开**{case_sensitive}**，否则不分大小写。

### {kind:slider} {#slider}
玩家选择一个数字，例如年份或温度。**{tolerance}**决定与正确数字相差多少仍算答对。

### {kind:pin-answer} {#pin-answer}
玩家点击图片上的一个位置。正确的区域由你画出。

### {kind:puzzle} {#puzzle}
玩家把各项按顺序排列，例如从最小到最大。

## 没有正确答案的题目 {#questions-without-a-right-answer}

这些题目不计分。结果会显示所有人的回答。

### {kind:poll} {#poll}
玩家选择一个选项。结果显示每个选项有多少人选。

### {kind:scale} {#scale}
玩家在两端之间选择一个点，例如从不同意到同意。

### {kind:nps} {#nps}
玩家用 0 到 10 表示自己有多大可能推荐某样东西。结果是一个从 −100 到 100 的分数。

### {kind:drop-pin} {#drop-pin}
玩家点击图片上的一个位置。结果会把所有位置显示在一起。

### {kind:word-cloud} {#word-cloud}
玩家提交几个词。一个词提交的次数越多，显示得就越大。

### {kind:open-ended} {#open-ended}
玩家用自己的话写下回答。

### {kind:brainstorm} {#brainstorm}
玩家提交想法，然后投票选出最好的想法。

## 幻灯片 {#slides}

幻灯片放在两道题之间。玩家不需要作答。

### {kind:info-slide} {#info-slide}
显示标题、一些文字和一张图片。

## 更改题目类型 {#change-the-kind-of-a-question}

在编辑器中点按**{question_type}**，选择另一种类型。题目和图片会保留。新类型没有的部分会被移除。
