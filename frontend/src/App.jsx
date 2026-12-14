
import { useState } from "react";
import "./App.css";

const API = "http://127.0.0.1:5000";

function App() {
  const [screen, setScreen] = useState("home");
  const [mode, setMode] = useState("");

  const [groupName, setGroupName] = useState("");
  const [groupCode, setGroupCode] = useState("");
  const [nickname, setNickname] = useState("");

  const [groupId, setGroupId] = useState(null);
  const [memberId, setMemberId] = useState(null);
  const [createdCode, setCreatedCode] = useState("");

  const [genres, setGenres] = useState([]);
  const [selectedGenres, setSelectedGenres] = useState([]);

  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [preferencesSaved, setPreferencesSaved] = useState(false);

  const [movies, setMovies] = useState([]);
  const [loadingMovies, setLoadingMovies] = useState(false);
  const [selectedMovie, setSelectedMovie] = useState(null);

  // Movie filters
  const [searchTitle, setSearchTitle] = useState("");
  const [filterYear, setFilterYear] = useState("");
  const [filterLanguage, setFilterLanguage] = useState("");
  const [filterRating, setFilterRating] = useState("");
  const [filterActor, setFilterActor] = useState("");
  const [filterDirector, setFilterDirector] = useState("");

  async function readResponse(response) {
    const data = await response.json();

    if (!response.ok || data.success === false) {
      throw new Error(
        data.message || data.error || "Something went wrong."
      );
    }

    return data;
  }

  async function loadGenres() {
    const response = await fetch(`${API}/api/genres`);
    const data = await readResponse(response);

    const genreList = Array.isArray(data) ? data : data.genres;

    if (!Array.isArray(genreList)) {
      throw new Error("Invalid genre data received.");
    }

    setGenres(genreList);
    setSelectedGenres([]);
    setPreferencesSaved(false);
    setMovies([]);
  }

  async function handleCreateGroup(e) {
    e.preventDefault();
    setLoading(true);
    setMessage("");

    try {
      const response = await fetch(`${API}/api/create-group`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          group_name: groupName,
          nickname
        })
      });

      const data = await readResponse(response);

      setGroupId(data.group_id);
      setMemberId(data.member_id);
      setCreatedCode(data.group_code);
      setGroupName(data.group_name || groupName);

      await loadGenres();
      setScreen("genres");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleJoinGroup(e) {
    e.preventDefault();
    setLoading(true);
    setMessage("");

    try {
      const response = await fetch(`${API}/api/join-group`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          group_code: groupCode,
          nickname
        })
      });

      const data = await readResponse(response);

      setGroupId(data.group_id);
      setMemberId(data.member_id);
      setGroupName(data.group_name || "Your movie group");
      setCreatedCode("");

      await loadGenres();
      setScreen("genres");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }

  function toggleGenre(genreId) {
    setSelectedGenres(previous =>
      previous.includes(genreId)
        ? previous.filter(id => id !== genreId)
        : [...previous, genreId]
    );

    setPreferencesSaved(false);
    setMovies([]);
    setMessage("");
  }

  async function savePreferences() {
    if (selectedGenres.length === 0) {
      setMessage("Please select at least one genre.");
      return;
    }

    setLoading(true);
    setMessage("");

    try {
      const response = await fetch(`${API}/api/save-preferences`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          member_id: memberId,
          genre_ids: selectedGenres
        })
      });

      const data = await readResponse(response);

      setPreferencesSaved(true);
      setMovies([]);
      setMessage(data.message || "Preferences saved successfully!");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }

  function resetFilters() {
    setSearchTitle("");
    setFilterYear("");
    setFilterLanguage("");
    setFilterRating("");
    setFilterActor("");
    setFilterDirector("");
  }

  async function getRecommendations() {
    if (!groupId) {
      setMessage("Group information is missing.");
      return;
    }

    setLoadingMovies(true);
    setMessage("");
    setMovies([]);

    try {
      const params = new URLSearchParams();

      if (filterYear.trim()) params.set("year", filterYear.trim());
      if (filterLanguage) params.set("language", filterLanguage);
      if (filterRating) params.set("min_rating", filterRating);
      if (filterActor.trim()) params.set("actor", filterActor.trim());
      if (filterDirector.trim()) params.set("director", filterDirector.trim());

      const query = params.toString();
      const url = `${API}/api/recommendations/${groupId}${query ? `?${query}` : ""}`;

      const response = await fetch(url);
      const data = await readResponse(response);

      setMovies(Array.isArray(data.movies) ? data.movies : []);
      setScreen("movies");

      if (!data.movies?.length) {
        setMessage(data.message || "No matching movies found. Try changing your filters.");
      }
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoadingMovies(false);
    }
  }

  const visibleMovies = movies.filter(movie =>
    (movie.title || "").toLowerCase().includes(searchTitle.trim().toLowerCase())
  );

  function goBack() {
    setScreen("home");
    setMode("");
    setMessage("");
    setGroupName("");
    setGroupCode("");
    setNickname("");
    setGroupId(null);
    setMemberId(null);
    setCreatedCode("");
    setSelectedGenres([]);
    setPreferencesSaved(false);
    setMovies([]);
    setSelectedMovie(null);
    resetFilters();
  }

  return (
    <div className="app">
      <nav className="navbar">
        <h2>🎬 MovieMatch</h2>
        <span>Find movies. Share moments.</span>
      </nav>

      {/* HOME */}
      {screen === "home" && (
        <main className="hero">
          <p className="tagline">YOUR FRIEND GROUP'S MOVIE NIGHT STARTS HERE</p>

          <h1>
            One Group.
            <br />
            <span>One Perfect Movie.</span>
          </h1>

          <p className="description">
            Combine your friends' movie tastes and discover films everyone will love.
          </p>

          {!mode ? (
            <div className="choice-container">
              <button className="choice-card" onClick={() => {
                setMode("create");
                setMessage("");
              }}>
                <span className="card-icon">✨</span>
                <h2>Create a Group</h2>
                <p>Start a movie group and invite your friends.</p>
                <span className="card-link">Get Started →</span>
              </button>

              <button className="choice-card" onClick={() => {
                setMode("join");
                setMessage("");
              }}>
                <span className="card-icon">🍿</span>
                <h2>Join a Group</h2>
                <p>Already have a code? Join your friends.</p>
                <span className="card-link">Join Now →</span>
              </button>
            </div>
          ) : (
            <form className="form-card" onSubmit={
              mode === "create" ? handleCreateGroup : handleJoinGroup
            }>
              <h2>{mode === "create" ? "Create Your Group" : "Join Your Friends"}</h2>

              {mode === "create" ? (
                <input
                  type="text"
                  placeholder="Enter group name"
                  value={groupName}
                  onChange={e => setGroupName(e.target.value)}
                  maxLength={100}
                  required
                />
              ) : (
                <input
                  type="text"
                  placeholder="Enter 6-digit group code"
                  value={groupCode}
                  onChange={e => setGroupCode(e.target.value.toUpperCase())}
                  maxLength={6}
                  required
                />
              )}

              <input
                type="text"
                placeholder="Enter your nickname"
                value={nickname}
                onChange={e => setNickname(e.target.value)}
                maxLength={50}
                required
              />

              <button className="submit-btn" disabled={loading}>
                {loading ? "Please wait..." : mode === "create" ? "Create Group" : "Join Group"}
              </button>

              {message && <p className="message error-message">{message}</p>}

              <button type="button" className="back-btn" onClick={goBack}>
                ← Back
              </button>
            </form>
          )}
        </main>
      )}

      {/* GENRES */}
      {screen === "genres" && (
        <main className="hero genre-hero">
          <p className="tagline">LET'S FIND YOUR PERFECT MOVIE</p>

          <h1>Choose Your<br /><span>Favourite Genres.</span></h1>

          <p className="description">
            Hey {nickname}! Select all the movie genres you enjoy.
          </p>

          {createdCode && (
            <div className="group-code">
              <span>Share this code with your friends</span>
              <strong>{createdCode}</strong>
            </div>
          )}

          <div className="genre-info">
            <span>Group: {groupName || "Your movie group"}</span>
            <span>{selectedGenres.length} selected</span>
          </div>

          <div className="genre-grid">
            {genres.map(genre => {
              const selected = selectedGenres.includes(genre.genre_id);

              return (
                <button
                  type="button"
                  key={genre.genre_id}
                  className={`genre-card ${selected ? "selected" : ""}`}
                  onClick={() => toggleGenre(genre.genre_id)}
                >
                  <span>{selected ? "✓" : "+"}</span>
                  {genre.genre_name}
                </button>
              );
            })}
          </div>

          <button className="submit-btn save-btn" onClick={savePreferences} disabled={loading}>
            {loading ? "Saving..." : "Save My Preferences"}
          </button>

          {message && (
            <p className={preferencesSaved ? "message" : "message error-message"}>
              {message}
            </p>
          )}

          {preferencesSaved && (
            <div className="success-card">
              <h2>🎉 Preferences Saved!</h2>
              <p>Your favourite genres are stored successfully.</p>
              <p>Group ID: {groupId}</p>
              <p>Member ID: {memberId}</p>
              <p>Invite your friends to join and save their genres!</p>

              <button className="submit-btn" onClick={getRecommendations} disabled={loadingMovies}>
                {loadingMovies ? "Finding Movies..." : "🎬 Find Matching Movies"}
              </button>
            </div>
          )}

          <button className="back-btn" onClick={goBack}>← Back to Home</button>
        </main>
      )}

      {/* MOVIE RESULTS */}
      {screen === "movies" && (
        <main className="results-page">
          <div className="results-heading">
            <p className="tagline">YOUR GROUP'S MOVIE MATCHES</p>
            <h1>Movie <span>Recommendations.</span></h1>
            <p className="description">
              Discover movies ranked according to your group's combined preferences.
            </p>
          </div>

          <section className="filter-panel">
            <h2>🔎 Find your perfect movie</h2>

            <div className="filter-grid">
              <label>
                Search movie title
                <input
                  placeholder="Search by title..."
                  value={searchTitle}
                  onChange={e => setSearchTitle(e.target.value)}
                />
              </label>

              <label>
                Release year
                <input
                  placeholder="e.g. 2024"
                  inputMode="numeric"
                  maxLength={4}
                  value={filterYear}
                  onChange={e => setFilterYear(e.target.value.replace(/\D/g, ""))}
                />
              </label>

              <label>
                Language
                <select value={filterLanguage} onChange={e => setFilterLanguage(e.target.value)}>
                  <option value="">All languages</option>
                  <option value="en">English</option>
                  <option value="ta">Tamil</option>
                  <option value="hi">Hindi</option>
                  <option value="te">Telugu</option>
                  <option value="ml">Malayalam</option>
                  <option value="kn">Kannada</option>
                  <option value="ko">Korean</option>
                  <option value="ja">Japanese</option>
                  <option value="fr">French</option>
                  <option value="es">Spanish</option>
                </select>
              </label>

              <label>
                Minimum rating
                <select value={filterRating} onChange={e => setFilterRating(e.target.value)}>
                  <option value="">Any rating</option>
                  <option value="5">5+</option>
                  <option value="6">6+</option>
                  <option value="7">7+</option>
                  <option value="8">8+</option>
                  <option value="9">9+</option>
                </select>
              </label>

              <label>
                Actor
                <input
                  placeholder="Actor name"
                  value={filterActor}
                  onChange={e => setFilterActor(e.target.value)}
                />
              </label>

              <label>
                Director
                <input
                  placeholder="Director name"
                  value={filterDirector}
                  onChange={e => setFilterDirector(e.target.value)}
                />
              </label>
            </div>

            <div className="filter-actions">
              <button className="submit-btn" onClick={getRecommendations} disabled={loadingMovies}>
                {loadingMovies ? "Searching..." : "Apply Filters"}
              </button>
              <button className="clear-btn" onClick={() => {
                resetFilters();
                setSearchTitle("");
                setTimeout(() => {
                  // Filters are reset; fetch unfiltered recommendations.
                  setMovies(current => current);
                }, 0);
              }}>
                Clear filters
              </button>
            </div>
            <p className="filter-note">
              Title search filters the current results. Other filters fetch matching movies from TMDB.
            </p>
          </section>

          {message && <p className="message error-message results-message">{message}</p>}

          <div className="results-count">
            Showing {visibleMovies.length} of {movies.length} movies
          </div>

          {visibleMovies.length > 0 ? (
            <div className="movie-grid">
              {visibleMovies.map(movie => (
                <button
                  type="button"
                  className="movie-card"
                  key={movie.movie_id}
                  onClick={() => setSelectedMovie(movie)}
                >
                  {movie.poster_url ? (
                    <img src={movie.poster_url} alt={movie.title} className="movie-poster" loading="lazy" />
                  ) : (
                    <div className="movie-poster no-poster">🎬</div>
                  )}

                  <div className="movie-details">
                    <h2>{movie.title}</h2>
                    <div className="movie-meta">
                      <span>{movie.release_year || "Year unknown"}</span>
                      <span>⭐ {Number(movie.rating || 0).toFixed(1)}</span>
                    </div>

                    <p className="movie-overview">
                      {movie.overview || "No description available."}
                    </p>

                    <div className="match-score">
                      <strong>{movie.match_percentage}% Group Match</strong>
                      <span>{movie.matched_member_count} of {movie.total_members} friends matched</span>
                    </div>

                    <div className="matched-genres">
                      {movie.matched_genres?.map(genre => (
                        <span key={genre}>{genre}</span>
                      ))}
                    </div>

                    <span className="details-hint">Click to view details →</span>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="empty-results">
              <h2>🍿 No movies found</h2>
              <p>Try another title or adjust your filters.</p>
            </div>
          )}

          <button className="submit-btn results-back" onClick={() => {
            setScreen("genres");
            setMessage("");
          }}>
            ← Back to Genres
          </button>
        </main>
      )}

      {/* MOVIE DETAILS POPUP */}
      {selectedMovie && (
        <div className="modal-overlay" onClick={() => setSelectedMovie(null)}>
          <section className="movie-modal" onClick={e => e.stopPropagation()}>
            <button className="modal-close" onClick={() => setSelectedMovie(null)}>×</button>

            <div className="modal-content">
              {selectedMovie.poster_url && (
                <img
                  src={selectedMovie.poster_url}
                  alt={selectedMovie.title}
                  className="modal-poster"
                />
              )}

              <div className="modal-info">
                <p className="tagline">MOVIE DETAILS</p>
                <h2>{selectedMovie.title}</h2>

                <div className="movie-meta">
                  <span>{selectedMovie.release_date || "Release date unknown"}</span>
                  <span>⭐ {Number(selectedMovie.rating || 0).toFixed(1)}</span>
                  <span>{selectedMovie.language?.toUpperCase() || "Language unknown"}</span>
                </div>

                <h3>Overview</h3>
                <p>{selectedMovie.overview || "No description available."}</p>

                <h3>Matched genres</h3>
                <div className="matched-genres">
                  {selectedMovie.matched_genres?.map(genre => (
                    <span key={genre}>{genre}</span>
                  ))}
                </div>

                <div className="modal-match">
                  <strong>{selectedMovie.match_percentage}% Group Match</strong>
                  <p>
                    Matched friends: {selectedMovie.matched_members?.join(", ") || "Not available"}
                  </p>
                </div>

                <p className="detail-note">
                  Ratings and movie information are provided by TMDB.
                </p>
              </div>
            </div>
          </section>
        </div>
      )}

      <footer>Made for friends & movie lovers ❤️</footer>
    </div>
  );
}

export default App;
