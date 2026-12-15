/** Phone path: hand the finished file to the browser's normal download manager
 *  (it lands in the phone's Downloads and shows in the browser's download list). */
export function browserDownload(url: string, fileName: string): void {
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
}
