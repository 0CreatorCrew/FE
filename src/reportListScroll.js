export function reportListScrollTop({ scrollTop, targetTop, containerTop = 0, headerBottom = containerTop }) {
  return Math.max(0, scrollTop + targetTop - Math.max(containerTop, headerBottom))
}
