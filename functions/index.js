export function onRequest() {
  return new Response("404 Not Found. Ошибка загрузки страницы. Попробуйте войти на сайт позже. Приносим извинения за доставленные неудобства!", {
    status: 404,
    headers: {
      "Content-Type": "text/plain; charset=UTF-8"
    }
  });
}
