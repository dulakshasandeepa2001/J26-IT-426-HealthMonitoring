"""
Django settings for medicare_project project.
"""

from pathlib import Path
from decouple import Config, RepositoryEmpty, RepositoryEnv
import importlib.util
import os
import socket
from medicare_project.database import build_database_config

# -----------------------------------------
# BASE DIRECTORY
# -----------------------------------------
BASE_DIR = Path(__file__).resolve().parent.parent

# Load this backend's .env explicitly; operating-system variables take priority.
ENV_FILE = BASE_DIR / '.env'
config = Config(RepositoryEnv(str(ENV_FILE)) if ENV_FILE.is_file() else RepositoryEmpty())

# -----------------------------------------
# SECURITY
# -----------------------------------------
SECRET_KEY = config('SECRET_KEY', default='SECRECT_KEY_setting')
DEBUG = config('DEBUG', default=True, cast=bool)
_raw_hosts = config('ALLOWED_HOSTS', default='*,localhost,127.0.0.1')
ALLOWED_HOSTS = [h.strip() for h in _raw_hosts.split(',') if h.strip()]
_render_host = os.environ.get('RENDER_EXTERNAL_HOSTNAME', '').strip()
if _render_host and _render_host not in ALLOWED_HOSTS:
    ALLOWED_HOSTS.append(_render_host)

# -----------------------------------------
# APPLICATIONS
# -----------------------------------------
INSTALLED_APPS = [
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',
    'rest_framework',
    'corsheaders',
    'accounts',
    'taskcreate',
    'prescription_context',
    'prescription_review',
    'medicine_knowledge',
    'prescription_drafts',
    'triage',
    'exposure_ml',
]

# Custom User Model
AUTH_USER_MODEL = 'accounts.User'

# -----------------------------------------
# MIDDLEWARE
# -----------------------------------------
MIDDLEWARE = [
    'django.middleware.security.SecurityMiddleware',
    *(
        ['whitenoise.middleware.WhiteNoiseMiddleware']
        if importlib.util.find_spec('whitenoise') is not None
        else []
    ),
    'corsheaders.middleware.CorsMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'medicare_project.database_availability.DatabaseAvailabilityMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
]

# -----------------------------------------
# URL & WSGI CONFIGURATION
# -----------------------------------------
ROOT_URLCONF = 'medicare_project.urls'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.debug',
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]

WSGI_APPLICATION = 'medicare_project.wsgi.application'

# -----------------------------------------
# DATABASE CONFIGURATION
# -----------------------------------------
DATABASES = {'default': build_database_config(config, BASE_DIR)}
# -----------------------------------------
# PASSWORD VALIDATION
# -----------------------------------------
AUTH_PASSWORD_VALIDATORS = [
    {
        'NAME': 'django.contrib.auth.password_validation.UserAttributeSimilarityValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.CommonPasswordValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.NumericPasswordValidator',
    },
]

# -----------------------------------------
# INTERNATIONALIZATION
# -----------------------------------------
LANGUAGE_CODE = 'en-us'
TIME_ZONE = 'UTC'
USE_I18N = True
USE_TZ = True

# -----------------------------------------
# STATIC FILES
# -----------------------------------------
STATIC_URL = 'static/'
STATIC_ROOT = BASE_DIR / 'staticfiles'

# -----------------------------------------
# DEFAULT AUTO FIELD
# -----------------------------------------
DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'

# -----------------------------------------
# REST FRAMEWORK CONFIG
# -----------------------------------------
REST_FRAMEWORK = {
    'DEFAULT_RENDERER_CLASSES': [
        'rest_framework.renderers.JSONRenderer',
    ],
    'DEFAULT_AUTHENTICATION_CLASSES': [],
    'UNAUTHENTICATED_USER': None,
    'UNAUTHENTICATED_TOKEN': None,
}

# -----------------------------------------
# CORS SETTINGS
# -----------------------------------------
CORS_ALLOW_ALL_ORIGINS = True
LOCAL_DEV_PORTS = range(3000, 3010)
LOCAL_DEV_ORIGINS = [
    f"http://{host}:{port}"
    for host in ("localhost", "127.0.0.1")
    for port in LOCAL_DEV_PORTS
]

_extra_frontend_origins = [
    o.strip().rstrip('/')
    for o in config('FRONTEND_URLS', default=config('FRONTEND_URL', default='')).split(',')
    if o.strip()
]

CORS_ALLOWED_ORIGINS = [
    *LOCAL_DEV_ORIGINS,
    *_extra_frontend_origins,
    "http://localhost:8081",
    "http://127.0.0.1:8081",
    "http://localhost:8082",
    "http://127.0.0.1:8082",
    "https://yuemlsjtzdpgclgnlogg.supabase.co",
]

CORS_ALLOWED_ORIGIN_REGEXES = [
    r"^http://(localhost|127\.0\.0\.1)(:\d+)?$",
    r"^http://192\.168\.\d+\.\d+(:\d+)?$",
    r"^http://10\.\d+\.\d+\.\d+(:\d+)?$",
    r"^http://172\.(1[6-9]|2\d|3[01])\.\d+\.\d+(:\d+)?$",
    r"^https://.*\.vercel\.app$",
    r"^https://.*\.onrender\.com$",
]

CORS_ALLOW_CREDENTIALS = True

CSRF_TRUSTED_ORIGINS = [
    *LOCAL_DEV_ORIGINS,
    *_extra_frontend_origins,
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://192.168.56.1:3000",
    "http://192.168.56.1:8000",
    "http://localhost:8000",
    "http://127.0.0.1:8000",
    "http://localhost:8081",
    "http://127.0.0.1:8081",
    "http://localhost:8082",
    "http://127.0.0.1:8082",
    "https://yuemlsjtzdpgclgnlogg.supabase.co",
    "https://*.vercel.app",
    "https://*.onrender.com",
]
if _render_host:
    CSRF_TRUSTED_ORIGINS.append(f"https://{_render_host}")

SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')
SESSION_COOKIE_HTTPONLY = True
SESSION_COOKIE_SAMESITE = 'None' if not DEBUG else 'Lax'
SESSION_COOKIE_SECURE = not DEBUG
CSRF_COOKIE_SAMESITE = 'None' if not DEBUG else 'Lax'
CSRF_COOKIE_SECURE = not DEBUG

# Component 1 worker receiver. Keep its key in backend/.env, never in the frontend.
# An existing active approved admin account can be the service identity; no staff
# privileges are needed. Empty defaults leave server-to-server ingestion disabled.
COMPONENT1_API_KEY = config('COMPONENT1_API_KEY', default='')
COMPONENT1_SERVICE_USER_ID = config('COMPONENT1_SERVICE_USER_ID', default=0, cast=int)

# Optional read-only demonstration of frozen synthetic research fixtures.
# Never enables real-patient model inputs, training, reviews or publication.
PRESCRIPTION_EXPERIMENTAL_ML_ENABLED = config('PRESCRIPTION_EXPERIMENTAL_ML_ENABLED', default=False, cast=bool)

