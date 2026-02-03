import { useEffect, useMemo, useRef, useState } from "react";
import "./App.css";

const API_BASE_URL = `http://${window.location.hostname}:3000`;
const PAGE_SIZE = 8;

const getCategoryQuery = (category) =>
  category && category !== "Todas"
    ? `?category=${encodeURIComponent(category)}`
    : "";

function App() {
  const [token, setToken] = useState("");
  const [role, setRole] = useState("");
  const [movies, setMovies] = useState([]);
  const [activeCategory, setActiveCategory] = useState("Todas");
  const [isScrolled, setIsScrolled] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [error, setError] = useState("");
  const [errorDetails, setErrorDetails] = useState([]);
  const [query, setQuery] = useState("");
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const searchTimeout = useRef(null);
  const prevCategory = useRef(activeCategory);
  const [authLoading, setAuthLoading] = useState(false);
  const [credentials, setCredentials] = useState({
    username: "admin",
    password: "admin123",
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editingMovie, setEditingMovie] = useState(null);
  const [categories, setCategories] = useState([]);
  const [myList, setMyList] = useState([]);
  const [myListLoading, setMyListLoading] = useState(false);
  const [listError, setListError] = useState("");
  const [isMyListOpen, setIsMyListOpen] = useState(false);
  const [movieForm, setMovieForm] = useState({
    title: "",
    description: "",
    poster_url: "",
    category_id: "",
    release_year: new Date().getFullYear(),
  });
  const [modal, setModal] = useState({
    isOpen: false,
    type: "",
    movie: null,
    title: "",
  });

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 30);
    };

    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const fetchMovies = async ({
    authToken,
    category,
    searchValue,
    nextOffset = 0,
    append = false,
  }) => {
    if (!authToken) return;
    setIsLoading(true);
    setError("");
    setErrorDetails([]);
    try {
      const queryParts = [
        `limit=${PAGE_SIZE}`,
        `offset=${nextOffset}`,
        searchValue ? `q=${encodeURIComponent(searchValue)}` : null,
      ].filter(Boolean);
      const categoryQuery = getCategoryQuery(category);
      const response = await fetch(
        `${API_BASE_URL}/api/movies${categoryQuery}${
          categoryQuery ? "&" : "?"
        }${queryParts.join("&")}`,
        {
          headers: {
            Authorization: `Bearer ${authToken}`,
          },
        }
      );

      if (!response.ok) {
        throw new Error("No fue posible cargar las peliculas.");
      }

      const data = await response.json();
      setMovies((prev) => (append ? [...prev, ...data.items] : data.items));
      setOffset(nextOffset);
      setHasMore(nextOffset + data.items.length < data.total);
    } catch (err) {
      setError(err.message);
      setErrorDetails([]);
    } finally {
      setIsLoading(false);
    }
  };

  const loginAndLoad = async () => {
    setAuthLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(credentials),
      });

      if (!response.ok) {
        throw new Error("Login fallido.");
      }

      const payload = await response.json();
      setToken(payload.token);
      setRole(payload.user.role);
      await fetchMovies({
        authToken: payload.token,
        category: activeCategory,
        searchValue: query,
        nextOffset: 0,
      });
      await fetchCategories(payload.token);
      await fetchMyList(payload.token);
    } catch (err) {
      setError(err.message);
      setErrorDetails([]);
      setIsLoading(false);
    } finally {
      setAuthLoading(false);
    }
  };

  const fetchCategories = async (authToken) => {
    try {
      const response = await fetch(`${API_BASE_URL}/api/categories`, {
        headers: {
          Authorization: `Bearer ${authToken}`,
        },
      });
      if (!response.ok) {
        throw new Error("No se pudieron cargar las categorias.");
      }
      const data = await response.json();
      setCategories(data);
      if (!movieForm.category_id && data.length > 0) {
        setMovieForm((prev) => ({ ...prev, category_id: data[0].id }));
      }
    } catch (err) {
      setError(err.message);
      setErrorDetails([]);
    }
  };

  const fetchMyList = async (authToken) => {
    if (!authToken) return;
    setMyListLoading(true);
    setListError("");
    try {
      const response = await fetch(`${API_BASE_URL}/api/list`, {
        headers: {
          Authorization: `Bearer ${authToken}`,
        },
      });
      if (!response.ok) {
        throw new Error("No se pudo cargar Mi lista.");
      }
      const data = await response.json();
      setMyList(data.items || []);
    } catch (err) {
      setListError(err.message);
    } finally {
      setMyListLoading(false);
    }
  };

  const handleCategoryClick = (category) => {
    setActiveCategory(category);
    setIsTransitioning(true);
    window.setTimeout(() => setIsTransitioning(false), 300);
  };

  useEffect(() => {
    if (!token) return;
    if (prevCategory.current !== activeCategory) {
      prevCategory.current = activeCategory;
      fetchMovies({
        authToken: token,
        category: activeCategory,
        searchValue: query,
        nextOffset: 0,
      });
      return;
    }
    if (searchTimeout.current) {
      clearTimeout(searchTimeout.current);
    }
    searchTimeout.current = window.setTimeout(() => {
      fetchMovies({
        authToken: token,
        category: activeCategory,
        searchValue: query,
        nextOffset: 0,
      });
    }, 250);
    return () => clearTimeout(searchTimeout.current);
  }, [query, token, activeCategory]);

  const handleLoadMore = () => {
    fetchMovies({
      authToken: token,
      category: activeCategory,
      searchValue: query,
      nextOffset: offset + PAGE_SIZE,
      append: true,
    });
  };

  const handleEdit = async (movie) => {
    if (role !== "admin") return;
    setModal({
      isOpen: true,
      type: "edit",
      movie,
      title: movie.title,
    });
  };

  const handleDelete = async (movie) => {
    if (role !== "admin") return;
    setModal({
      isOpen: true,
      type: "delete",
      movie,
      title: movie.title,
    });
  };

  const handleFormChange = (field, value) => {
    setMovieForm((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const resetForm = () => {
    setEditingMovie(null);
    setMovieForm({
      title: "",
      description: "",
      poster_url: "",
      category_id: categories[0]?.id ?? "",
      release_year: new Date().getFullYear(),
    });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (role !== "admin") return;
    setIsSubmitting(true);
    setError("");
    setErrorDetails([]);

    try {
      const endpoint = editingMovie
        ? `${API_BASE_URL}/api/movies/${editingMovie.id}`
        : `${API_BASE_URL}/api/movies`;
      const method = editingMovie ? "PUT" : "POST";

      const response = await fetch(endpoint, {
        method,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(movieForm),
      });

      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        setErrorDetails(payload.details || []);
        throw new Error(payload.message || "No se pudo guardar la pelicula.");
      }

      await fetchMovies({
        authToken: token,
        category: activeCategory,
        searchValue: query,
        nextOffset: 0,
      });
      resetForm();
    } catch (err) {
      setError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLogout = () => {
    setToken("");
    setRole("");
    setMovies([]);
    setQuery("");
    setOffset(0);
    setHasMore(false);
    setError("");
    setErrorDetails([]);
    setMyList([]);
    setListError("");
    setIsMyListOpen(false);
  };

  const closeModal = () => {
    setModal({ isOpen: false, type: "", movie: null, title: "" });
  };

  const handleModalSave = async () => {
    if (!modal.movie) return;
    const newTitle = modal.title.trim();
    if (!newTitle || newTitle === modal.movie.title) {
      closeModal();
      return;
    }

    setError("");
    setErrorDetails([]);

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/movies/${modal.movie.id}`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ title: newTitle }),
        }
      );

      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        setErrorDetails(payload.details || []);
        throw new Error(payload.message || "No se pudo actualizar la pelicula.");
      }

      await fetchMovies({
        authToken: token,
        category: activeCategory,
        searchValue: query,
        nextOffset: 0,
      });
      closeModal();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleModalDelete = async () => {
    if (!modal.movie) return;
    setError("");
    setErrorDetails([]);
    try {
      const response = await fetch(
        `${API_BASE_URL}/api/movies/${modal.movie.id}`,
        {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        setErrorDetails(payload.details || []);
        throw new Error(payload.message || "No se pudo eliminar la pelicula.");
      }

      await fetchMovies({
        authToken: token,
        category: activeCategory,
        searchValue: query,
        nextOffset: 0,
      });
      closeModal();
    } catch (err) {
      setError(err.message);
    }
  };

  const myListIdSet = useMemo(
    () => new Set(myList.map((movie) => movie.id)),
    [myList]
  );

  const handleToggleList = async (movie) => {
    if (!token) return;
    setListError("");
    const isInList = myListIdSet.has(movie.id);
    try {
      const response = await fetch(`${API_BASE_URL}/api/list/${movie.id}`, {
        method: isInList ? "DELETE" : "POST",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error("No se pudo actualizar Mi lista.");
      }

      if (isInList) {
        setMyList((prev) => prev.filter((item) => item.id !== movie.id));
      } else {
        const payload = await response.json();
        setMyList((prev) => [payload, ...prev]);
      }
    } catch (err) {
      setListError(err.message);
    }
  };

  const renderMovieCard = (movie) => (
    <article key={movie.id} className="movie-card">
      <img src={movie.poster_url} alt={movie.title} />
      {role === "admin" && (
        <div className="movie-card__actions">
          <button onClick={() => handleEdit(movie)}>Editar</button>
          <button onClick={() => handleDelete(movie)}>Eliminar</button>
        </div>
      )}
      <div className="movie-card__body">
        <h3>{movie.title}</h3>
        <p>{movie.description}</p>
        <div className="movie-card__meta">
          <span>{movie.release_year}</span>
          <span>{movie.Category?.name}</span>
        </div>
        <button
          className={`movie-card__list ${
            myListIdSet.has(movie.id) ? "movie-card__list--active" : ""
          }`}
          onClick={() => handleToggleList(movie)}
        >
          {myListIdSet.has(movie.id)
            ? "Quitar de mi lista"
            : "Agregar a mi lista"}
        </button>
      </div>
    </article>
  );

  const renderMyListItem = (movie) => (
    <article key={movie.id} className="mylist-item">
      <img src={movie.poster_url} alt={movie.title} />
      <div className="mylist-item__body">
        <h4>{movie.title}</h4>
        <p>{movie.description}</p>
        <div className="mylist-item__meta">
          <span>{movie.release_year}</span>
          <span>{movie.Category?.name}</span>
        </div>
      </div>
      <button
        className="mylist-item__remove"
        onClick={() => handleToggleList(movie)}
      >
        Quitar
      </button>
    </article>
  );

  const featuredMovie = movies[0] || {
    title: "Horizonte Omega",
    description: "Exploracion espacial con foco en IA y seguridad.",
    poster_url: "https://picsum.photos/1200/700?space",
    release_year: 2025,
    Category: { name: "Ciencia ficcion" },
  };

  if (!token) {
    return (
      <div className="auth">
        <div className="auth__card">
          <h1>Iniciar sesion</h1>
          <p>Accede con tus credenciales para ver la galeria.</p>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              setError("");
              loginAndLoad();
            }}
          >
            <label>
              Usuario
              <input
                type="text"
                value={credentials.username}
                onChange={(event) =>
                  setCredentials((prev) => ({
                    ...prev,
                    username: event.target.value,
                  }))
                }
                required
              />
            </label>
            <label>
              Contrasena
              <input
                type="password"
                value={credentials.password}
                onChange={(event) =>
                  setCredentials((prev) => ({
                    ...prev,
                    password: event.target.value,
                  }))
                }
                required
              />
            </label>
            {error && (
              <div className="status status--error">
                <div>{error}</div>
                {errorDetails.length > 0 && (
                  <ul className="status__list">
                    {errorDetails.map((detail) => (
                      <li key={detail}>{detail}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}
            <button className="btn btn--primary" type="submit">
              {authLoading ? "Ingresando..." : "Ingresar"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="app">
      <nav className={`navbar ${isScrolled ? "navbar--solid" : ""}`}>
        <div className="navbar__brand">
          <span className="brand__dot" />
          CinePulse
        </div>
        <div className="navbar__links">
          <a href="#categorias">Categorias</a>
          <a href="#estrenos">Estrenos</a>
          <a href="#tendencias">Tendencias</a>
        </div>
        <div className="navbar__search">
          <input
            type="search"
            placeholder="Buscar pelicula..."
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        <div className="navbar__actions">
          <button
            className="navbar__cta"
            onClick={() => setIsMyListOpen((prev) => !prev)}
          >
            {isMyListOpen ? "Ocultar mi lista" : "Mi lista"}
          </button>
          <button className="navbar__logout" onClick={handleLogout}>
            Salir
          </button>
        </div>
      </nav>

      {isMyListOpen && (
        <div className="mylist-panel">
          <div className="mylist-panel__header">
            <div>
              <h3>Mi lista</h3>
              <p>Guardadas para ver mas tarde.</p>
            </div>
            <button
              className="mylist-panel__close"
              onClick={() => setIsMyListOpen(false)}
            >
              Cerrar
            </button>
          </div>
          {myListLoading ? (
            <div className="status">Cargando Mi lista...</div>
          ) : listError ? (
            <div className="status status--error">{listError}</div>
          ) : myList.length === 0 ? (
            <div className="status">
              Aun no agregaste peliculas a Mi lista.
            </div>
          ) : (
            <div className="mylist-panel__content">
              {myList.map((movie) => renderMyListItem(movie))}
            </div>
          )}
        </div>
      )}

      <header className="hero">
        <img src={featuredMovie.poster_url} alt={featuredMovie.title} />
        <div className="hero__overlay" />
        <div className="hero__content">
          <span className="hero__tag">Destacada</span>
          <h1>{featuredMovie.title}</h1>
          <p>{featuredMovie.description}</p>
          <div className="hero__meta">
            <span>{featuredMovie.release_year}</span>
            <span>{featuredMovie.Category?.name || "Categoria"}</span>
          </div>
          <div className="hero__actions">
            <button className="btn btn--primary">Reproducir</button>
            <button className="btn btn--ghost">Ver detalles</button>
          </div>
        </div>
      </header>

      <main className="content">
        {role === "admin" && (
          <section className="section admin">
            <div className="section__header">
              <h2>Panel admin</h2>
              <p>Crear y editar peliculas desde el dashboard.</p>
            </div>
            <form className="admin__form" onSubmit={handleSubmit}>
              <input
                type="text"
                placeholder="Titulo"
                value={movieForm.title}
                onChange={(event) =>
                  handleFormChange("title", event.target.value)
                }
                required
              />
              <input
                type="text"
                placeholder="URL del poster"
                value={movieForm.poster_url}
                onChange={(event) =>
                  handleFormChange("poster_url", event.target.value)
                }
                required
              />
              <input
                type="number"
                placeholder="Ano de estreno"
                value={movieForm.release_year}
                onChange={(event) =>
                  handleFormChange("release_year", Number(event.target.value))
                }
                required
              />
              <select
                value={movieForm.category_id}
                onChange={(event) =>
                  handleFormChange("category_id", Number(event.target.value))
                }
                required
              >
                {categories.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.name}
                  </option>
                ))}
              </select>
              <textarea
                placeholder="Descripcion"
                value={movieForm.description}
                onChange={(event) =>
                  handleFormChange("description", event.target.value)
                }
                required
              />
              <div className="admin__actions">
                <button className="btn btn--primary" type="submit">
                  {isSubmitting
                    ? "Guardando..."
                    : editingMovie
                      ? "Actualizar"
                      : "Crear"}
                </button>
                {editingMovie && (
                  <button
                    type="button"
                    className="btn btn--ghost"
                    onClick={resetForm}
                  >
                    Cancelar
                  </button>
                )}
              </div>
            </form>
          </section>
        )}
        <section id="categorias" className="section">
          <div className="section__header">
            <h2>Categorias</h2>
            <p>Explora peliculas filtradas en tiempo real.</p>
          </div>
          <div className="chips">
            {["Todas", ...categories.map((cat) => cat.name)].map((category) => (
              <button
                key={category}
                className={`chip ${
                  activeCategory === category ? "chip--active" : ""
                }`}
                onClick={() => handleCategoryClick(category)}
              >
                {category}
              </button>
            ))}
          </div>
        </section>

        <section id="estrenos" className="section">
          <div className="section__header">
            <h2>Galeria dinamica</h2>
            <p>Contenido generado desde la API del backend.</p>
          </div>
          {isLoading ? (
            <div className="status">Cargando peliculas...</div>
          ) : error ? (
            <div className="status status--error">
              <div>{error}</div>
              {errorDetails.length > 0 && (
                <ul className="status__list">
                  {errorDetails.map((detail) => (
                    <li key={detail}>{detail}</li>
                  ))}
                </ul>
              )}
            </div>
          ) : (
            <>
              <div
                className={`grid ${
                  isTransitioning ? "grid--fade" : "grid--show"
                }`}
              >
                {movies.map((movie) => renderMovieCard(movie))}
              </div>
              {hasMore && (
                <div className="load-more">
                  <button className="btn btn--ghost" onClick={handleLoadMore}>
                    Cargar mas
                  </button>
      </div>
              )}
            </>
          )}
        </section>
      </main>
      {modal.isOpen && (
        <div className="modal">
          <div className="modal__backdrop" onClick={closeModal} />
          <div className="modal__content">
            {modal.type === "edit" ? (
              <>
                <h3>Editar titulo</h3>
                <p>Actualiza el titulo de la pelicula seleccionada.</p>
                <input
                  type="text"
                  value={modal.title}
                  onChange={(event) =>
                    setModal((prev) => ({
                      ...prev,
                      title: event.target.value,
                    }))
                  }
                />
                <div className="modal__actions">
                  <button className="btn btn--ghost" onClick={closeModal}>
                    Cancelar
                  </button>
                  <button className="btn btn--primary" onClick={handleModalSave}>
                    Guardar
        </button>
                </div>
              </>
            ) : (
              <>
                <h3>Eliminar pelicula</h3>
                <p>
                  Confirmas eliminar "{modal.movie?.title}" de forma
                  permanente?
                </p>
                <div className="modal__actions">
                  <button className="btn btn--ghost" onClick={closeModal}>
                    Cancelar
                  </button>
                  <button className="btn btn--primary" onClick={handleModalDelete}>
                    Eliminar
                  </button>
      </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
