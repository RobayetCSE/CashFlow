const stars = [...document.querySelectorAll('[data-rating]')];
const label = document.querySelector('#ratingLabel');
const notice = document.querySelector('#saveNotice');
let rating = Number(localStorage.getItem('cashflow_demo_rating') || 0);

function renderRating(animate = false) {
  stars.forEach((star, index) => {
    const active = index < rating;
    star.classList.toggle('active', active);
    star.setAttribute('aria-pressed', String(Number(star.dataset.rating) === rating));
    if (animate && active) {
      star.classList.remove('pop');
      void star.offsetWidth;
      star.classList.add('pop');
    }
  });
  label.textContent = rating ? `${rating} / 5 stars selected` : 'Select your rating';
  notice.classList.remove('show');
  notice.classList.add('hide');
}

stars.forEach(star => {
  star.addEventListener('click', () => {
    rating = Number(star.dataset.rating);
    renderRating(true);
  });
});

document.querySelector('#saveRating').addEventListener('click', () => {
  if (!rating) { label.textContent = 'Please select a star first.'; return; }
  localStorage.setItem('cashflow_demo_rating', String(rating));
  notice.classList.replace('hide', 'show');
});

renderRating();
