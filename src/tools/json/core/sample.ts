/**
 * JSON to try the page with, on one line as a server sends it. Everything in
 * it is made up. It is a text and not made from an object, as that would lose
 * what it is there to show: a number too long for most programs, and 1250.00.
 */
export const SAMPLE =
  '{"data":{"caseInfo":{"ID":"MYORG-LOANS-WORK L-1001","businessID":"L-1001","caseTypeName":"Loan request","status":"Pending-Approval","urgency":10,"createTime":"2027-01-04T09:15:30.000Z","createdBy":"ann@example.com",' +
  '"content":{"classID":"MyOrg-Loans-Work-Request","pyLabel":"Loan for a café","Amount":1250.00,"Currency":"EUR","AccountNumber":12345678901234567890,"IsUrgent":false,"ApprovedBy":null,' +
  '"Applicant":{"FullName":"Ann Example","Email":"ann@example.com","Address":{"Street":"1 Sample Street","City":"Sampletown","Country":"NL"}},' +
  '"Documents":[{"Name":"Business plan.pdf","Pages":12,"Checked":true},{"Name":"Identity card.png","Pages":1,"Checked":false}]},' +
  '"stages":[{"ID":"PRIM0","name":"Create","visited_status":"completed"},{"ID":"PRIM1","name":"Approval","visited_status":"active"},{"ID":"PRIM2","name":"Payment","visited_status":"future"}],' +
  '"assignments":[{"ID":"ASSIGN-WORKLIST MYORG-LOANS-WORK L-1001!APPROVAL_FLOW","name":"Approve the loan","canPerform":"true","actions":[{"ID":"Approve","name":"Approve"},{"ID":"Reject","name":"Reject"}]}],"followers":[]}}}'
