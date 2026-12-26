// Extra Chinese strings and patterns for the DOM safety net (lib/dom-translate.ts).
import {zhErrors} from './error-zh';
export const zhExtra:Record<string,string>={
  ...zhErrors,
  'Shared moments. Clear balances. Your own rhythm.':'共同的时光，清楚的账目，属于你的节奏。',
  'Prepaid, not consumed:':'已预付、尚未消费：','· Planned total:':'· 计划总额：','. Estimates are planning figures and do not create expense debt.':'。预估只是规划数字，不会产生欠款。','Set up fund':'设置基金','Fund currency':'基金币种','Contribution amounts':'供款金额','Departure in':'距离出发','Overview':'概览','Add plan':'添加计划','Not set':'未设置','Not planned':'未计划','Status':'状态','Active':'进行中','Traveller':'旅行者','Timezone not set':'未设置时区','Plan status':'计划状态','Filter traveller':'按旅行者筛选','Plans list':'计划列表','Move up':'上移','Move down':'下移','+ Linked return flight':'+ 关联的回程航班',
  'Flight':'航班','Hotel':'酒店','Activity':'活动','Food':'餐饮','Transport':'交通','Shopping':'购物','Other':'其他','Outbound flight':'去程航班','Return flight':'回程航班','Booked':'已预订','Planned':'计划中','Cancelled':'已取消','Confirmed':'已确认','Everyone':'所有人',
  'All activities':'所有活动','+ Add task':'+ 添加任务',
  'Deactivate':'停用','Reactivate':'重新启用','Manage':'管理',
  'Member · own data only':'成员 · 只看自己的数据','Custom':'自定义',
  'Add expenses':'添加账单','Edit expenses they added':'编辑自己添加的账单',"Edit everyone's expenses":'编辑所有人的账单','Record or undo payments':'记录或撤销付款','Edit plans and bookings':'编辑计划和预订','Download shared reports':'下载共享报表',"See everyone's expenses":'查看所有人的账单',
  'Their own Money · Trip viewing only':'只看自己的记账 · 旅行仅可查看','No sign-in access':'没有登录权限',
  "They can see their own spending, related payments and expenses they added. Adding an expense won't reveal anyone else's expenses.":'他们能看到自己的花费、相关付款和自己添加的账单。添加账单不会让他们看到别人的账单。',
  "Members see the itinerary and their own Money. You can separately allow plan editing or access to everyone's expenses and payments. Only you can change access.":'成员可以看到行程和自己的记账。你可以另外允许编辑计划，或查看所有人的账单和付款。只有你能修改权限。',
  'Load my overview':'加载我的概览','Anyone':'任何人','All statuses':'所有状态',
  'Open personal expense details →':'查看个人账单详情 →','Review expenses paid upfront →':'查看垫付的账单 →','Open My Settlement →':'打开我的结算 →',
  'Spending mix':'花费构成','Daily spending':'每日花费','Top merchants':'常去商家','About this settlement':'关于这次结算',
  'This bill still has an outstanding friend repayment in Settle up. Amounts there include recorded payments and opposite debts cancelled out within each pair.':'这张账单在结算里还有一笔朋友欠款没有结清。那里的金额已包含已记录的付款，以及每两人之间互相抵消的欠款。',
  'My final consumption':'我的最终消费','My item share':'我的项目份额','Edit':'编辑','Delete':'删除','Personal spending insights':'个人花费分析','My expenses list':'我的账单列表',
  'People & Saved people':'成员与常用人员','Member':'成员',' · Not linked to an email':' · 未关联邮箱','· Not linked to an email':'· 未关联邮箱','Link email':'关联邮箱','Edit access':'编辑权限','Set inactive':'设为停用','Add member':'添加成员','Open People & Access':'打开成员与权限','Money':'记账',
  'Not linked to an email':'未关联邮箱',
};
export const zhPatterns:Array<[RegExp,(m:RegExpMatchArray)=>string]>=[
  [/^(.+) · Reference (\S+)$/,m=>`${zhErrors[m[1]]??m[1]} · 参考编号 ${m[2]}`],
  [/^Budget remaining (.+)$/,m=>`预算剩余 ${m[1]}`],
  [/^Each person · (.+)$/,m=>`每人 · ${m[1]}`],
  [/^(\d+) days? to go$/,m=>`还有 ${m[1]} 天`],
  [/^Paid by (.+)$/,m=>`${m[1]} 付款`],
  [/^(.+) consumed$/,m=>`消费 ${m[1]}`],
  [/^(\d+) members?$/,m=>`${m[1]} 位成员`],
  [/^(\d+) expenses?$/,m=>`${m[1]} 条账单`],
];
