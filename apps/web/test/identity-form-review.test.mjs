import test from 'node:test';
import assert from 'node:assert/strict';
import {rebaseField,rebaseGrants,accessUnavailable,uncertainOtpRequest,eligibleRoleChoices,replacementRole,reviewNeedsRefresh,financeSaleRecoveryRevoked,sessionReadRetryable,otpTimeLabel} from '../src/modules/identity/form-review.ts';
test('US-004-QA06: stale refresh preserves intentional fields, not old untouched values',()=>{
  assert.equal(rebaseField('old','old','new'),'new');
  assert.equal(rebaseField('old','intentional','new'),'intentional');
});
test('US-006-QA09 / US-007-QA02: stale role review keeps new server grants unless intentionally removed',()=>{
  assert.deepEqual(rebaseGrants(['a','b'],['a','c'],['a','b','d']),['a','c','d']);
  assert.deepEqual(rebaseGrants(['a'],['a'],['b']),['b']);
});
test('US-003-QA05 / US-004-QA05 / US-007-QA05: remove denied private forms, not correctable conflicts',()=>{
  for(const code of ['ACCESS_DENIED','NOT_FOUND'])assert.equal(accessUnavailable({code}),true);
  for(const code of ['STALE_RECORD','STALE_MEMBERSHIP','CSRF_DENIED','GRANT_EXCEEDS_ACCESS','INVALID_FIELD','DUPLICATE_MOBILE'])assert.equal(accessUnavailable({code}),false);
  assert.equal(accessUnavailable(null),false);
});
test('US-002-QA11/12: transport and 5xx cannot establish a code was not sent',()=>{
  for(const status of [undefined,0,500,503,504])assert.equal(uncertainOtpRequest(status),true);
  for(const status of [401,403,422,429])assert.equal(uncertainOtpRequest(status),false);
});

test('US-004-QA04: current inactive or ineligible role is not inserted into the replacement picker',()=>{
  const eligible={id:'eligible',name:'Eligible role'};
  assert.deepEqual(eligibleRoleChoices([eligible],undefined,'inactive-current'),[eligible]);
  assert.deepEqual(eligibleRoleChoices([],undefined,'inactive-current'),[]);
  assert.deepEqual(eligibleRoleChoices([],eligible,'eligible'),[eligible]);
  assert.deepEqual(eligibleRoleChoices([eligible],eligible,'eligible'),[eligible]);
});
test('US-004-QA06: keeping current role never overwrites a concurrent change; only explicit replacement is submitted',()=>{
  assert.equal(replacementRole('','new-current'),undefined);
  assert.equal(replacementRole('new-current','new-current'),undefined);
  assert.equal(replacementRole('intentional','new-current'),'intentional');
});

test('US-006-QA09 / US-007-QA02 and BE-02 stale mutations require a fresh review',()=>{
  for(const code of ['STALE_RECORD','STALE_MEMBERSHIP'])assert.equal(reviewNeedsRefresh({code}),true);
  for(const code of ['VALIDATION','NAME_IN_USE','CHECK_STATUS','ACCESS_DENIED'])assert.equal(reviewNeedsRefresh({code}),false);
  assert.equal(reviewNeedsRefresh(null),false);
});

test('BE14 US002-QA03/04/09: revoked finance or payment access discards only finance sale recovery',()=>{
  const finance={financeEvidenceId:'fixture-evidence',quoteInput:{payments:[]}},ordinary={quoteInput:{payments:[]}};
  assert.equal(financeSaleRecoveryRevoked('sales.pos.complete',finance,['finance.do.lookup','sales.pos.payment_record']),false);
  for(const actions of [[],['finance.do.lookup'],['sales.pos.payment_record']]){
    assert.equal(financeSaleRecoveryRevoked('sales.pos.complete',finance,actions),true);
    assert.equal(financeSaleRecoveryRevoked('sales.pos.complete',ordinary,actions),false);
  }
  assert.equal(financeSaleRecoveryRevoked('finance.providers.manage',finance,[]),false);
});

import {groupWorkspaceNavigation,workspaceLanding,locationReturnPath} from '../src/modules/identity/workspace-navigation.ts';
test('workspace grouping retains only current permitted features, including custom-role subsets',()=>{
 const items=[{path:'/pos',allowedActions:['pos','branch']},{path:'/inventory',allowedActions:['stock']},{path:'/reports',allowedActions:['report']},{path:'/future',allowedActions:['future']},{path:'/denied',allowedActions:[]},{path:'/inventory',allowedActions:['stock']}];
 const groups=groupWorkspaceNavigation(items,['stock','report','future','pos']);
 assert.deepEqual(groups.map(g=>g.label),['Stock & purchasing','Accounts & reports','Other permitted features']);
 assert.deepEqual(groups.flatMap(g=>g.items.map(n=>n.path)),['/inventory','/reports','/future']);
 assert.deepEqual(groupWorkspaceNavigation(items,[]),[]);
});

test('US-003-QA01/07/08: role launch is ordered by authoritative menu and denied entries never launch',()=>{
 const n=[{path:'/pos',allowedActions:['pos','branch']},{path:'/reports',allowedActions:['report']},{path:'/administration/users',allowedActions:['users']},{path:'/working-location',allowedActions:['branch']}];
 assert.equal(workspaceLanding(n,['pos','branch','report']),'/pos');
 assert.equal(workspaceLanding(n,['report']),'/reports');
 assert.equal(workspaceLanding(n,['users','branch']),'/home');
 assert.equal(workspaceLanding(n,[]),'/home');
});
test('BE02 scope switch returns only to currently authorized feature root, not former record',()=>{
 const n=[{path:'/sales',allowedActions:['sales']},{path:'/sales-returns/history',allowedActions:['returns']},{path:'/working-location',allowedActions:['branch']}];
 assert.equal(locationReturnPath('/sales/old-record',n,['sales']),'/sales');
 assert.equal(locationReturnPath('/sales-returns/history/old-record',n,['returns']),'/sales-returns/history');
 assert.equal(locationReturnPath('/sales/old-record',n,['branch']),'/home');
 assert.equal(locationReturnPath('/working-location',n,['branch']),'/home');
});

test('location return restores only permitted blank entries, not record drafts',()=>{const navigation=[{path:'/purchases',allowedActions:['purchases.view']}];const actions=['purchases.view','locations.context','purchases.create','purchases.cost_enter','suppliers.lookup'];assert.equal(locationReturnPath('/purchases/new',navigation,actions),'/purchases/new');assert.equal(locationReturnPath('/purchases/new',navigation,actions.filter(a=>a!=='purchases.cost_enter')),'/purchases');assert.equal(locationReturnPath('/purchases/old-draft',navigation,actions),'/purchases');assert.equal(locationReturnPath('/purchases/new',[],actions),'/home');});


test('US-003-QA03: only transient session reads are eligible for a single recovery',()=>{
  assert.equal(sessionReadRetryable(0,'NETWORK'),true);
  for(const status of [500,502,503,504])assert.equal(sessionReadRetryable(status,'UNAVAILABLE'),true);
  for(const status of [401,403,429,422])assert.equal(sessionReadRetryable(status,'SIGN_IN_REQUIRED'),false);
  assert.equal(sessionReadRetryable(0,'INVALID_RESPONSE'),false);
});
test('US-002-QA06/13: long daily OTP wait displays hours without changing the duration',()=>{
  assert.equal(otpTimeLabel(59),'00:59');
  assert.equal(otpTimeLabel(60),'01:00');
  assert.equal(otpTimeLabel(3599),'59:59');
  assert.equal(otpTimeLabel(3600),'1h 00m 00s');
  assert.equal(otpTimeLabel(206*60),'3h 26m 00s');
  assert.equal(otpTimeLabel(86400),'24h 00m 00s');
});
