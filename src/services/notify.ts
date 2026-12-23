export const canNotify = () => typeof Notification !== 'undefined'
export async function askPermission() {
  return canNotify() && (Notification.permission === 'granted' || (await Notification.requestPermission()) === 'granted')
}
/** Funziona solo con l'app aperta (anche in secondo piano): ad app chiusa servirebbe un server. */
export async function notify(title: string, body: string, tag: string) {
  if (!canNotify() || Notification.permission !== 'granted') return
  const reg = await navigator.serviceWorker?.getRegistration()
  if (reg) await reg.showNotification(title, { body, tag, icon: 'icon-192.png' })
  else new Notification(title, { body, tag })
}
