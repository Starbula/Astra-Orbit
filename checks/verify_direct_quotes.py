"""Consecutive chat turns stay compact while real context remains navigable."""
from verify_support import d, join, js, start, shutdown, wait_for


def check():
    join("Check the star map")
    def user(text, **kw):
        return d("send", targets=["primary"], text=text, **kw)["id"]
    def answer(number, text):
        return d("send", sender="primary", targets=["@user"], reply=number, text=text)["id"]

    greeting = user("Hi there")
    answer(greeting, "Hello!")
    result = answer(user("Is the map ready?"), "Yes, all routes passed.")
    user("Thank you")
    answer(greeting, "I can see the first message now.")
    user("Great", reply=result)
    answer(user("can you check the labels too"), "The labels fit.")
    answer(user("Looks good"), "Thanks.")
    start()
    js("select('primary')")
    wait_for("document.querySelectorAll('.ac-row').length===11")
    visible = js("return $$('.ac-excerpt .ac-original span').map(e=>e.textContent)")
    assert visible == ["Is the map ready?", "Hi there", "Yes, all routes passed.", "can you check the labels too"],visible
    assert js("return $$('.ac-row.ac-response').length") == 4
    js("$$('.ac-excerpt')[0].click()")
    assert js("return $$('.ac-row').length") == 11
    print("PASS normal turns, question, earlier context, explicit reply and punctuation-free request")


try:
    check()
finally:
    shutdown()
