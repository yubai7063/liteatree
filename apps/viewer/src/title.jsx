// Upstream sets the last word of "Merry Christmas" in italics; keep that for any title.
export function Title({ text }) {
  const at=text.trimEnd().lastIndexOf(' ')
  if(at<0)return text
  return <>{text.slice(0,at)} <em>{text.slice(at+1)}</em></>
}
