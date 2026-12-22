const owner = window.frameElement?.getAttribute('data-prism-user')
export const embedded = !!owner
export const storageKey = (name:string) => owner ? 'prism:core:'+encodeURIComponent(owner)+':'+name : name
