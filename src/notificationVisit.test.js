import { expect, it, vi } from 'vitest'
import { createNotificationCenter } from './notificationCenter'

const item = (read = false, incidentId = null) => ({ id:91,recipientId:7,read,unread:!read,createdAt:'2026-12-09T10:00:00+09:00',target:{orderId:12,batchNo:'LOT-0007',stepNo:3,incidentId,report:'incident'} })
async function setup() {
  let stored=item()
  const api={notificationPage:vi.fn(async()=>({items:[structuredClone(stored)],unreadCount:stored.read?0:1,nextBeforeId:null})),
    readNotification:vi.fn(async()=>{stored=item(true,27);return{notification:structuredClone(stored),unreadCount:0}})}
  const center=createNotificationCenter(api);center.setUser(7,1,'process');await center.load();center.toggle();await center.load()
  let valid=true
  const nav={current:()=>valid&&center.open,valid:()=>valid&&center.open,resolve:vi.fn(async()=>({path:'/reports/incidents/27/incident'})),navigate:vi.fn(async()=>true)}
  return{api,center,nav,invalidate:()=>{valid=false},setStored:value=>{stored=value}}
}
it('읽음 응답의 갱신 target으로 이동하고 중복 클릭은 같은 작업·이동 한 번으로 합친다',async()=>{
  const{api,center,nav}=await setup(),pending=Promise.withResolvers()
  api.readNotification.mockReturnValueOnce(pending.promise)
  const first=center.visit(center.items[0],nav),duplicate=center.visit(center.items[0],nav)
  expect(first).toBe(duplicate);expect(center.processing).toBe(true)
  pending.resolve({notification:item(true,811),unreadCount:0});await first
  expect(nav.resolve.mock.calls[0][0].target.incidentId).toBe(811)
  expect(api.readNotification).toHaveBeenCalledTimes(1);expect(nav.navigate).toHaveBeenCalledTimes(1)
  expect(center.open).toBe(false);expect(center.items[0].read).toBe(true);expect(center.unread).toBe(0)
})
it('읽음 실패는 이동하지 않고 기존 오류·배지·패널을 보존한다',async()=>{
  const{api,center,nav}=await setup();api.readNotification.mockRejectedValueOnce(new Error('read failed'))
  await center.visit(center.items[0],nav)
  expect(nav.resolve).not.toHaveBeenCalled();expect(center.message(91)).toBe('read failed')
  expect(center.open).toBe(true);expect(center.unread).toBe(1);expect(center.items[0].read).toBe(false)
})
it('이동 실패는 읽음·패널을 보존하고 다음 방문은 GET만 하며 읽음 POST를 반복하지 않는다',async()=>{
  const{api,center,nav}=await setup();nav.navigate.mockRejectedValueOnce(new Error('route failed'))
  await center.visit(center.items[0],nav)
  expect(center.open).toBe(true);expect(center.items[0].read).toBe(true);expect(center.unread).toBe(0)
  expect(center.message(91)).toBe('route failed')
  const before=api.notificationPage.mock.calls.length
  await center.visit(center.items[0],nav)
  expect(api.readNotification).toHaveBeenCalledTimes(1);expect(api.notificationPage.mock.calls.length).toBe(before+1)
  expect(center.open).toBe(false)
})
it('이미 읽은 알림은 GET으로 최신 target을 확인해 쓰기 없이 방문한다',async()=>{
  const{api,center,nav,setStored}=await setup();setStored(item(true,28));await center.load()
  setStored(item(true,29));await center.visit(center.items[0],nav)
  expect(api.readNotification).not.toHaveBeenCalled();expect(nav.resolve.mock.calls[0][0].target.incidentId).toBe(29)
})
it('미연결 목적지는 읽음만 유지하고 패널에서 기존 안내를 표시한다',async()=>{
  const{center,nav}=await setup();nav.resolve.mockResolvedValue(null)
  await center.visit(center.items[0],nav)
  expect(nav.navigate).not.toHaveBeenCalled();expect(center.open).toBe(true)
  expect(center.items[0].read).toBe(true);expect(center.message(91)).toContain('아직 연결되지')
})
it.each(['account','role','version','logout','offline','dispose'])('%s 경계 후 늦은 읽음·이동·패널 변경을 버린다',async kind=>{
  const{api,center,nav}=await setup(),pending=Promise.withResolvers();api.readNotification.mockReturnValueOnce(pending.promise)
  const visiting=center.visit(center.items[0],nav)
  if(kind==='account')center.setUser(8,2,'quality')
  if(kind==='role')center.setUser(7,1,'quality')
  if(kind==='version')center.setUser(7,2,'process')
  if(kind==='logout')center.setUser(null,2,null)
  if(kind==='offline')center.suspend(7,1,'process')
  if(kind==='dispose')center.dispose()
  pending.resolve({notification:item(true,27),unreadCount:0});await visiting
  expect(nav.resolve).not.toHaveBeenCalled();expect(nav.navigate).not.toHaveBeenCalled();expect(center.open).toBe(false)
})
it('목적지 GET 중 계정 전환은 신호를 취소하고 늦은 resolver를 버린다',async()=>{
  const{center,nav}=await setup(),pending=Promise.withResolvers();nav.resolve.mockReturnValueOnce(pending.promise)
  const visiting=center.visit(center.items[0],nav)
  await vi.waitFor(()=>expect(nav.resolve).toHaveBeenCalledOnce())
  const signal=nav.resolve.mock.calls[0][1].signal
  center.setUser(null,2,null);expect(signal.aborted).toBe(true)
  pending.resolve({path:'/reports/incidents/27/incident'});await visiting;expect(nav.navigate).not.toHaveBeenCalled()
})
it('패널 닫힘·출발 경로 변경 후 늦은 이동을 시작하지 않는다',async()=>{
  const{api,center,nav,invalidate}=await setup(),pending=Promise.withResolvers();api.readNotification.mockReturnValueOnce(pending.promise)
  const visiting=center.visit(center.items[0],nav);invalidate();center.close()
  pending.resolve({notification:item(true,27),unreadCount:0});await visiting
  expect(nav.navigate).not.toHaveBeenCalled();expect(center.open).toBe(false);expect(center.items[0].read).toBe(true)
})
it('처음부터 미확정 인증이면 읽음 요청 자체를 시작하지 않는다',async()=>{
  const{api,center,nav,invalidate}=await setup();invalidate()
  await center.visit(center.items[0],nav);expect(api.readNotification).not.toHaveBeenCalled()
})
