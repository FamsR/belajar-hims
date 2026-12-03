<?php

use CodeIgniter\Router\RouteCollection;

/** @var RouteCollection $routes */
//$routes->get('/', 'Home::index');
$routes->get('/patients', 'Patients::index');
$routes->get('/patients/create', 'Patients::create');
$routes->post('/patients/store', 'Patients::store');
$routes->get('/patients/edit/(:num)', 'Patients::edit/$1');
$routes->post('/patients/update/(:num)', 'Patients::update/$1');
$routes->post('/patients/delete/(:num)', 'Patients::delete/$1');

$routes->get('/register', 'Auth::register');
$routes->post('/register', 'Auth::storeRegister');
$routes->get('/login', 'Auth::login');
$routes->post('/login', 'Auth::processLogin');
$routes->post('/logout', 'Auth::logout');
$routes->get('/', 'Auth::login');