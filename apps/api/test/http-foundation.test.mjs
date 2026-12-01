import test from 'node:test';
import assert from 'node:assert/strict';
import { safeHttpError, ApiFault, publicFault, abortIncompleteResponse } from '../src/platform/http-fault.ts';
import { denyUndeliveredLocationScope } from '../src/platform/location-scope.ts';
test('approved error envelope and safe fallback', () => {
  assert.deepEqual(safeHttpError(403), {status:403,body:{error:{code:'HTTP_403',message:'You do not have permission for this action.'}}});
  assert.deepEqual(safeHttpError(777), {status:500,body:{error:{code:'UNEXPECTED',message:'Something went wrong. Please try again later.'}}});
});
test('developer-defined error details preserve field and retry guidance', () => {
  const error = new ApiFault(429,{code:'WAIT',message:'Wait before trying again.',retryAfterSeconds:60});
  assert.equal(error.safe.retryAfterSeconds,60);
  assert.ok(Object.isFrozen(error.safe));
});
test('undelivered location scope is always denied', async () => {
  assert.equal(await denyUndeliveredLocationScope.permits({actorId:'synthetic',action:'inventory.view',locationId:'synthetic'}),false);
});

test('public errors keep precise field guidance and reject technical copy',()=>{
 const good={code:'VALIDATION',message:'Select a product from the list.',field:'skuId',retryAfterSeconds:60};
 assert.deepEqual(publicFault(422,good),good);
 for(const message of ['TypeError: Cannot read properties of undefined','SQLSTATE 23505: duplicate key value','SELECT * FROM users','Failed at 10000000-0000-4000-8000-000000000001','postgresql://user:secret@db.example/test','line one\nline two']){
  const result=publicFault(422,{code:'VALIDATION',message,field:'skuId'});assert.equal(result.message,'Check the entered information and try again.');assert.equal(result.code,'VALIDATION');assert.equal(result.field,'skuId');
 }
 assert.deepEqual(publicFault(403,{code:'not-a-code',message:'Access denied.',field:'10000000-0000-4000-8000-000000000001',supportRef:'private'}),{code:'HTTP_403',message:'Access denied.'});
});
test('request diagnostics correlate failures, exclude sensitive data, and emit once',async()=>{
 const {EventEmitter}=await import('node:events');
 const {observeHttp,observeHttpFailure,operationDiagnostic,bindObservedActor,recordTransactionRetry}=await import('../src/platform/request-observability.ts');
 const out=[],original={info:console.info,warn:console.warn,error:console.error};
 for(const level of Object.keys(original))console[level]=line=>out.push(JSON.parse(line));
 try{
  const req={url:'/api/v1/purchases/10000000-0000-4000-8000-000000000001?mobile=9999999999',method:'POST',headers:{authorization:'Bearer hidden'},body:{secret:'private'}};
  const res=Object.assign(new EventEmitter(),{statusCode:503});let supportRef;
  observeHttp(req,res,()=>{req.route={path:'/api/v1/purchases/:id'};bindObservedActor('a'.repeat(32));bindObservedActor('10000000-0000-4000-8000-000000000001');recordTransactionRetry();recordTransactionRetry();operationDiagnostic('warn','OTP_VERIFY_UNCONFIRMED',undefined,'msg91','unknown');supportRef=observeHttpFailure(req,503,'REPORT_UNAVAILABLE',{code:'57014',message:'private SQL',stack:'secret'});});
  res.emit('finish');res.emit('close');assert.equal(out.length,2);assert.match(supportRef,/^[0-9A-F]{12}$/);assert.equal(out[0].supportRef,supportRef);assert.equal(out[1].supportRef,supportRef);assert.equal(out[1].operation,'/api/v1/purchases/:id');assert.equal(out[1].status,503);assert.equal(out[1].actorRef,'a'.repeat(32));assert.equal(out[1].transactionRetries,2);assert.equal(out[1].failureStatus,503);assert.equal(out[1].cause,'57014');assert.ok(out[1].durationMs>=0);assert.ok(out[1].at);
  assert.doesNotMatch(JSON.stringify(out),/9999999999|10000000-0000|hidden|private SQL|secret/);
  const success=Object.assign(new EventEmitter(),{statusCode:200});observeHttp({url:'/api/v1/health/live',method:'GET'},success,()=>{});success.emit('finish');assert.equal(out.length,2);
  const canceled=Object.assign(new EventEmitter(),{statusCode:200});observeHttp({url:'/api/v1/reports/SALES',method:'GET'},canceled,()=>{});canceled.emit('close');canceled.emit('finish');assert.equal(out.at(-1).status,499);assert.equal(out.length,3);
  const fallback=observeHttpFailure({url:'/api/v1/auth/otp/request',method:'POST'},500,'UNEXPECTED',new TypeError('private'));assert.equal(out.at(-1).supportRef,fallback);assert.equal(out.at(-1).cause,'TYPE_ERROR');
  const lateReq={url:'/api/v1/sales/example',method:'GET'},late=Object.assign(new EventEmitter(),{statusCode:200});observeHttp(lateReq,late,()=>{});observeHttpFailure(lateReq,500,'UNEXPECTED',new Error('private'));late.emit('finish');assert.equal(out.at(-1).status,200);assert.equal(out.at(-1).failureStatus,500);assert.equal(out.at(-1).severity,'error');observeHttpFailure(lateReq,500,'UNEXPECTED',new Error('private'));assert.equal(out.at(-1).category,'HTTP_AFTER_RESPONSE_FAILED');
 }finally{Object.assign(console,original);}
});

test('late failures abort incomplete responses without disturbing finished or destroyed responses',()=>{
 let aborted=0;
 const response={writableFinished:false,destroyed:false,destroy(){aborted++;this.destroyed=true;}};
 abortIncompleteResponse(response);assert.equal(aborted,1);
 abortIncompleteResponse(response);assert.equal(aborted,1);
 abortIncompleteResponse({writableFinished:true,destroyed:false,destroy(){assert.fail('finished response must remain intact');}});
});

import {isPassiveReadRequest,observeHttp as observeActivity} from '../src/platform/request-observability.ts';
test('passive read classification is request local and cannot suppress mutation activity',async()=>{
 const {EventEmitter}=await import('node:events');
 for(const [method,headers,expected] of [['GET',{'x-beaha-activity':'passive'},true],['HEAD',{'x-beaha-activity':'passive'},true],['GET',{'x-beaha-activity':'interactive'},false],['GET',{},false],['POST',{'x-beaha-activity':'passive'},false],['PATCH',{'x-beaha-activity':'passive'},false]]){
  const res=Object.assign(new EventEmitter(),{statusCode:200});
  await new Promise((resolve,reject)=>observeActivity({url:'/api/v1/health',method,headers},res,()=>{Promise.resolve().then(()=>{assert.equal(isPassiveReadRequest(),expected);res.emit('finish');resolve();}).catch(reject);}));
  assert.equal(isPassiveReadRequest(),false);
 }
});
