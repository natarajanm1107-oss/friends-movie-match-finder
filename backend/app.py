
from flask import Flask, request, jsonify
from flask_cors import CORS
import mysql.connector
from mysql.connector import Error
from dotenv import load_dotenv
import requests
import os
import random
import string

load_dotenv()

app = Flask(__name__)
CORS(app)

TMDB_API_KEY = os.getenv("TMDB_API_KEY")
TMDB_BASE_URL = "https://api.themoviedb.org/3"
TMDB_IMAGE_URL = "https://image.tmdb.org/t/p/w500"


# --------------------------------------------------
# DATABASE CONNECTION
# --------------------------------------------------

def get_db_connection():
    return mysql.connector.connect(
        host=os.getenv("DB_HOST"),
        user=os.getenv("DB_USER"),
        password=os.getenv("DB_PASSWORD"),
        database=os.getenv("DB_NAME"),
        port=int(os.getenv("DB_PORT", 3306))
    )


# --------------------------------------------------
# TMDB API HELPER
# --------------------------------------------------

def tmdb_get(endpoint, params=None):
    if not TMDB_API_KEY:
        raise Exception("TMDB_API_KEY is missing from your .env file.")

    api_params = params.copy() if params else {}
    api_params["api_key"] = TMDB_API_KEY

    response = requests.get(
        f"{TMDB_BASE_URL}/{endpoint}",
        params=api_params,
        timeout=20
    )

    response.raise_for_status()
    return response.json()


def get_tmdb_genres():
    data = tmdb_get("genre/movie/list")
    return data.get("genres", [])


def search_tmdb_person(person_name):
    if not person_name:
        return None

    data = tmdb_get(
        "search/person",
        {"query": person_name}
    )

    results = data.get("results", [])

    if not results:
        return None

    return results[0]["id"]


# --------------------------------------------------
# HOME AND DATABASE TEST
# --------------------------------------------------

@app.route("/", methods=["GET"])
def home():
    return jsonify({
        "message": "Friends Movie Match Finder Backend is running!"
    })


@app.route("/api/test-db", methods=["GET"])
def test_db():
    connection = None
    cursor = None

    try:
        connection = get_db_connection()
        cursor = connection.cursor()
        cursor.execute("SELECT DATABASE()")
        database_name = cursor.fetchone()[0]

        return jsonify({
            "status": "success",
            "database": database_name
        })

    except Error as e:
        return jsonify({
            "status": "error",
            "message": str(e)
        }), 500

    finally:
        if cursor:
            cursor.close()
        if connection and connection.is_connected():
            connection.close()


# --------------------------------------------------
# GENERATE UNIQUE GROUP CODE
# --------------------------------------------------

def generate_group_code():
    return "".join(
        random.choices(string.ascii_uppercase + string.digits, k=6)
    )


# --------------------------------------------------
# CREATE GROUP
# --------------------------------------------------

@app.route("/api/create-group", methods=["POST"])
def create_group():
    data = request.get_json(silent=True) or {}

    group_name = data.get("group_name", "").strip()
    nickname = data.get("nickname", "").strip()

    if not group_name or not nickname:
        return jsonify({
            "success": False,
            "message": "Group name and nickname are required."
        }), 400

    connection = None
    cursor = None

    try:
        connection = get_db_connection()
        cursor = connection.cursor()

        group_code = None

        for _ in range(10):
            candidate = generate_group_code()

            cursor.execute(
                "SELECT group_id FROM movie_groups WHERE group_code = %s",
                (candidate,)
            )

            if cursor.fetchone() is None:
                group_code = candidate
                break

        if not group_code:
            raise Exception("Could not generate a unique group code.")

        cursor.execute(
            """
            INSERT INTO movie_groups (group_name, group_code)
            VALUES (%s, %s)
            """,
            (group_name, group_code)
        )

        group_id = cursor.lastrowid

        cursor.execute(
            """
            INSERT INTO group_members (group_id, nickname)
            VALUES (%s, %s)
            """,
            (group_id, nickname)
        )

        member_id = cursor.lastrowid
        connection.commit()

        return jsonify({
            "success": True,
            "message": "Group created successfully!",
            "group_id": group_id,
            "group_code": group_code,
            "member_id": member_id,
            "nickname": nickname
        }), 201

    except Error as e:
        if connection:
            connection.rollback()

        return jsonify({
            "success": False,
            "message": str(e)
        }), 500

    except Exception as e:
        if connection:
            connection.rollback()

        return jsonify({
            "success": False,
            "message": str(e)
        }), 500

    finally:
        if cursor:
            cursor.close()
        if connection and connection.is_connected():
            connection.close()


# --------------------------------------------------
# JOIN GROUP
# --------------------------------------------------

@app.route("/api/join-group", methods=["POST"])
def join_group():
    data = request.get_json(silent=True) or {}

    group_code = data.get("group_code", "").strip().upper()
    nickname = data.get("nickname", "").strip()

    if not group_code or not nickname:
        return jsonify({
            "success": False,
            "message": "Group code and nickname are required."
        }), 400

    connection = None
    cursor = None

    try:
        connection = get_db_connection()
        cursor = connection.cursor(dictionary=True)

        cursor.execute(
            """
            SELECT group_id, group_name
            FROM movie_groups
            WHERE group_code = %s
            """,
            (group_code,)
        )

        group = cursor.fetchone()

        if not group:
            return jsonify({
                "success": False,
                "message": "Invalid group code."
            }), 404

        cursor.execute(
            """
            INSERT INTO group_members (group_id, nickname)
            VALUES (%s, %s)
            """,
            (group["group_id"], nickname)
        )

        member_id = cursor.lastrowid
        connection.commit()

        return jsonify({
            "success": True,
            "message": "Joined group successfully!",
            "group_id": group["group_id"],
            "group_name": group["group_name"],
            "member_id": member_id,
            "nickname": nickname
        })

    except mysql.connector.IntegrityError:
        if connection:
            connection.rollback()

        return jsonify({
            "success": False,
            "message": "This nickname is already used in the group."
        }), 409

    except Error as e:
        if connection:
            connection.rollback()

        return jsonify({
            "success": False,
            "message": str(e)
        }), 500

    finally:
        if cursor:
            cursor.close()
        if connection and connection.is_connected():
            connection.close()


# --------------------------------------------------
# GET AVAILABLE GENRES
# --------------------------------------------------

@app.route("/api/genres", methods=["GET"])
def get_genres():
    connection = None
    cursor = None

    try:
        connection = get_db_connection()
        cursor = connection.cursor(dictionary=True)

        cursor.execute(
            """
            SELECT genre_id, genre_name
            FROM genres
            ORDER BY genre_name
            """
        )

        genres = cursor.fetchall()

        return jsonify({
            "success": True,
            "genres": genres
        })

    except Error as e:
        return jsonify({
            "success": False,
            "message": str(e)
        }), 500

    finally:
        if cursor:
            cursor.close()
        if connection and connection.is_connected():
            connection.close()


# --------------------------------------------------
# SAVE MEMBER GENRE PREFERENCES
# --------------------------------------------------

@app.route("/api/save-preferences", methods=["POST"])
def save_preferences():
    data = request.get_json(silent=True) or {}

    member_id = data.get("member_id")
    genre_ids = data.get("genre_ids", [])

    if not isinstance(member_id, int) or member_id <= 0:
        return jsonify({
            "success": False,
            "message": "A valid member ID is required."
        }), 400

    if not isinstance(genre_ids, list):
        return jsonify({
            "success": False,
            "message": "Genre IDs must be a list."
        }), 400

    try:
        genre_ids = list(set(genre_ids))

        if any(
            not isinstance(genre_id, int) or genre_id <= 0
            for genre_id in genre_ids
        ):
            return jsonify({
                "success": False,
                "message": "Invalid genre IDs."
            }), 400

        connection = get_db_connection()
        cursor = connection.cursor()

        cursor.execute(
            "SELECT member_id FROM group_members WHERE member_id = %s",
            (member_id,)
        )

        if not cursor.fetchone():
            return jsonify({
                "success": False,
                "message": "Member not found."
            }), 404

        if genre_ids:
            placeholders = ",".join(["%s"] * len(genre_ids))

            cursor.execute(
                f"""
                SELECT genre_id
                FROM genres
                WHERE genre_id IN ({placeholders})
                """,
                tuple(genre_ids)
            )

            valid_ids = {row[0] for row in cursor.fetchall()}

            if valid_ids != set(genre_ids):
                return jsonify({
                    "success": False,
                    "message": "One or more selected genres are invalid."
                }), 400

        cursor.execute(
            "DELETE FROM member_preferences WHERE member_id = %s",
            (member_id,)
        )

        if genre_ids:
            cursor.executemany(
                """
                INSERT INTO member_preferences (member_id, genre_id)
                VALUES (%s, %s)
                """,
                [(member_id, genre_id) for genre_id in genre_ids]
            )

        connection.commit()

        return jsonify({
            "success": True,
            "message": "Preferences saved successfully!"
        })

    except Error as e:
        if "connection" in locals():
            connection.rollback()

        return jsonify({
            "success": False,
            "message": str(e)
        }), 500

    finally:
        if "cursor" in locals():
            cursor.close()
        if "connection" in locals() and connection.is_connected():
            connection.close()


# --------------------------------------------------
# GET GROUP MEMBERS AND THEIR PREFERENCES
# --------------------------------------------------

def get_group_preferences(group_id):
    connection = get_db_connection()
    cursor = connection.cursor(dictionary=True)

    try:
        cursor.execute(
            """
            SELECT
                gm.member_id,
                gm.nickname,
                g.genre_name
            FROM group_members gm
            LEFT JOIN member_preferences mp
                ON gm.member_id = mp.member_id
            LEFT JOIN genres g
                ON mp.genre_id = g.genre_id
            WHERE gm.group_id = %s
            ORDER BY gm.member_id
            """,
            (group_id,)
        )

        rows = cursor.fetchall()

        members = {}

        for row in rows:
            member_id = row["member_id"]

            if member_id not in members:
                members[member_id] = {
                    "member_id": member_id,
                    "nickname": row["nickname"],
                    "genres": set()
                }

            if row["genre_name"]:
                members[member_id]["genres"].add(
                    row["genre_name"].strip().lower()
                )

        return list(members.values())

    finally:
        cursor.close()
        connection.close()


# --------------------------------------------------
# RECOMMEND MOVIES USING COMBINED PREFERENCES
# --------------------------------------------------

@app.route("/api/recommendations/<int:group_id>", methods=["GET"])
def get_recommendations(group_id):
    try:
        members = get_group_preferences(group_id)

        if not members:
            return jsonify({
                "success": False,
                "message": "Group not found or it has no members."
            }), 404

        members_with_preferences = [
            member for member in members if member["genres"]
        ]

        if not members_with_preferences:
            return jsonify({
                "success": False,
                "message": "No members have saved their genre preferences yet."
            }), 400

        # Build the combined genre list.
        combined_genres = set()

        for member in members_with_preferences:
            combined_genres.update(member["genres"])

        # Get TMDB genre IDs and match them to our MySQL genres.
        tmdb_genres = get_tmdb_genres()

        genre_name_to_id = {
            genre["name"].strip().lower(): genre["id"]
            for genre in tmdb_genres
        }

        selected_tmdb_genres = []

        for genre_name in combined_genres:
            tmdb_id = genre_name_to_id.get(genre_name)

            if tmdb_id:
                selected_tmdb_genres.append(tmdb_id)

        if not selected_tmdb_genres:
            return jsonify({
                "success": False,
                "message": "Could not match your selected genres with TMDB genres."
            }), 400

        # Optional filters from the frontend.
        year = request.args.get("year")
        language = request.args.get("language")
        min_rating = request.args.get("min_rating")
        actor = request.args.get("actor", "").strip()
        director = request.args.get("director", "").strip()

        discover_params = {
            "with_genres": "|".join(
                str(genre_id) for genre_id in selected_tmdb_genres
            ),
            "sort_by": "popularity.desc",
            "include_adult": "false",
            "page": 1
        }

        if year:
            if not year.isdigit() or len(year) != 4:
                return jsonify({
                    "success": False,
                    "message": "Enter a valid four-digit release year."
                }), 400

            discover_params["primary_release_year"] = year

        if language:
            discover_params["with_original_language"] = language

        if min_rating:
            try:
                rating_value = float(min_rating)

                if rating_value < 0 or rating_value > 10:
                    raise ValueError()

                discover_params["vote_average.gte"] = rating_value

            except ValueError:
                return jsonify({
                    "success": False,
                    "message": "Minimum rating must be between 0 and 10."
                }), 400

        # Actor filter.
        if actor:
            actor_id = search_tmdb_person(actor)

            if not actor_id:
                return jsonify({
                    "success": True,
                    "total_members": len(members),
                    "message": "No matching actor was found.",
                    "movies": []
                })

            discover_params["with_cast"] = actor_id

        # Director filter.
        if director:
            director_id = search_tmdb_person(director)

            if not director_id:
                return jsonify({
                    "success": True,
                    "total_members": len(members),
                    "message": "No matching director was found.",
                    "movies": []
                })

            discover_params["with_crew"] = director_id

        # Fetch up to three pages of movie results.
        movie_results = []

        for page in range(1, 4):
            discover_params["page"] = page

            data = tmdb_get(
                "discover/movie",
                discover_params
            )

            movie_results.extend(data.get("results", []))

            if page >= data.get("total_pages", 1):
                break

        # Calculate how well every movie matches the group.
        ranked_movies = []

        total_members = len(members)
        total_preferences = sum(
            len(member["genres"])
            for member in members_with_preferences
        )

        for movie in movie_results:
            movie_genre_ids = set(movie.get("genre_ids", []))

            movie_genre_names = {
                genre["name"].strip().lower()
                for genre in tmdb_genres
                if genre["id"] in movie_genre_ids
            }

            matched_members = []
            matched_genres = set()
            matched_preference_count = 0

            for member in members:
                member_genres = member["genres"]
                matching_genres = member_genres.intersection(
                    movie_genre_names
                )

                if matching_genres:
                    matched_members.append(member["nickname"])
                    matched_genres.update(matching_genres)
                    matched_preference_count += len(matching_genres)

            if not matched_members:
                continue

            member_match_percentage = (
                len(matched_members) / total_members
            ) * 100

            preference_match_percentage = (
                matched_preference_count / total_preferences
            ) * 100 if total_preferences else 0

            # Give greater importance to matching more friends.
            match_score = (
                member_match_percentage * 0.70
                + preference_match_percentage * 0.30
            )

            poster_path = movie.get("poster_path")

            ranked_movies.append({
                "movie_id": movie.get("id"),
                "title": movie.get("title"),
                "overview": movie.get("overview"),
                "release_date": movie.get("release_date"),
                "release_year": (
                    movie.get("release_date", "")[:4]
                    if movie.get("release_date")
                    else None
                ),
                "rating": movie.get("vote_average"),
                "vote_count": movie.get("vote_count"),
                "language": movie.get("original_language"),
                "poster_path": poster_path,
                "poster_url": (
                    TMDB_IMAGE_URL + poster_path
                    if poster_path else None
                ),
                "genre_ids": movie.get("genre_ids", []),
                "matched_genres": sorted(matched_genres),
                "matched_members": matched_members,
                "matched_member_count": len(matched_members),
                "total_members": total_members,
                "match_percentage": round(
                    member_match_percentage, 1
                ),
                "match_score": round(match_score, 1)
            })

        # Highest group match first; use rating as tie-breaker.
        ranked_movies.sort(
            key=lambda movie: (
                movie["match_score"],
                movie["rating"] or 0,
                movie["vote_count"] or 0
            ),
            reverse=True
        )

        # Limit the number of results returned.
        try:
            limit = int(request.args.get("limit", 30))
            limit = max(1, min(limit, 50))
        except ValueError:
            limit = 30

        return jsonify({
            "success": True,
            "group_id": group_id,
            "total_members": total_members,
            "members_with_preferences": len(
                members_with_preferences
            ),
            "combined_genres": sorted(combined_genres),
            "total_movies": len(ranked_movies),
            "movies": ranked_movies[:limit]
        })

    except requests.exceptions.RequestException as e:
        return jsonify({
            "success": False,
            "message": "Could not connect to TMDB. Check your internet connection and API key.",
            "details": str(e)
        }), 502

    except Exception as e:
        return jsonify({
            "success": False,
            "message": str(e)
        }), 500


# --------------------------------------------------
# RUN FLASK SERVER
# --------------------------------------------------

if __name__ == "__main__":
    app.run(
        host="127.0.0.1",
        port=5000,
        debug=True
    )
