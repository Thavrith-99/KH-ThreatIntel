/** Starts the motion of a part of the landing page when a person can see it. The styles do the rest. */
const watcher = new IntersectionObserver(
  (entries) => {
    for (const { isIntersecting, target } of entries) {
      if (!isIntersecting) continue;
      target.classList.add('seen');
      watcher.unobserve(target);
    }
  },
  { rootMargin: '0px 0px -25% 0px' },
);
for (const part of document.querySelectorAll('.scene, .name')) watcher.observe(part);
