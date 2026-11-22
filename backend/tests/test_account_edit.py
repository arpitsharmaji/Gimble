"""Editing your own account details and email."""
import itertools

_n = itertools.count(1)


def make_user(client, role="customer"):
    email = f"edit{next(_n)}@example.com"
    r = client.post("/api/auth/register", json={"name": "Edit Me", "email": email, "password": "Passw0rdX", "dob": "1998-03-03",
                                                "city": "Delhi", "role": role, "gender": "female", "accept_terms": True})
    assert r.status_code == 200, r.text
    return {"Authorization": "Bearer " + r.json()["access_token"]}, email


GOOD = {"name": "Edited Name", "dob": "1995-07-09", "gender": "male", "city": "Pune"}


def test_edit_details(client):
    h, _ = make_user(client)
    me = client.get("/api/auth/me", headers=h).json()
    assert me["dob"] == "1998-03-03"
    r = client.patch("/api/auth/profile", json=GOOD, headers=h)
    assert r.status_code == 200 and r.json()["user"]["name"] == "Edited Name" and r.json()["user"]["city"] == "Pune"
    me = client.get("/api/auth/me", headers=h).json()
    assert me["gender"] == "male" and me["dob"] == "1995-07-09" and me["age"] >= 30
    # saving the same values changes nothing
    assert client.patch("/api/auth/profile", json=GOOD, headers=h).json()["message"] == "No changes to save."


def test_edit_details_validation(client):
    h, _ = make_user(client)
    assert client.patch("/api/auth/profile", json={**GOOD, "dob": "2015-01-01"}, headers=h).status_code == 400     # under 18
    assert client.patch("/api/auth/profile", json={**GOOD, "dob": "1900-01-01"}, headers=h).status_code == 400     # not plausible
    assert client.patch("/api/auth/profile", json={**GOOD, "gender": "robot"}, headers=h).status_code == 400
    assert client.patch("/api/auth/profile", json={**GOOD, "name": "Escort Services 24x7"}, headers=h).status_code == 400
    assert client.patch("/api/auth/profile", json={**GOOD, "name": "A"}, headers=h).status_code == 422
    assert client.patch("/api/auth/profile", json=GOOD).status_code == 401                                         # must be logged in
    assert client.get("/api/auth/me", headers=h).json()["name"] == "Edit Me"                                       # nothing was saved


def test_change_email(client):
    h, old = make_user(client)
    other, other_email = make_user(client)
    assert client.post("/api/auth/change-email", json={"new_email": "fresh1@example.com", "password": "WrongPass1"}, headers=h).status_code == 400
    assert client.post("/api/auth/change-email", json={"new_email": other_email, "password": "Passw0rdX"}, headers=h).status_code == 409
    assert client.post("/api/auth/change-email", json={"new_email": old, "password": "Passw0rdX"}, headers=h).status_code == 400
    r = client.post("/api/auth/change-email", json={"new_email": "Fresh1@Example.com", "password": "Passw0rdX"}, headers=h)
    assert r.status_code == 200 and r.json()["user"]["email"] == "fresh1@example.com" and r.json()["user"]["email_verified"] is False
    assert client.post("/api/auth/login", json={"email": "fresh1@example.com", "password": "Passw0rdX"}).status_code == 200
    assert client.post("/api/auth/login", json={"email": old, "password": "Passw0rdX"}).status_code == 401
    token = r.json()["dev_verify_link"].split("/")[-1]
    assert client.post("/api/auth/verify-email", json={"token": token}).status_code == 200
    assert client.get("/api/auth/me", headers=h).json()["email_verified"] is True
